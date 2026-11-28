"""Match external buyer records (procurement plans, funding lists, ...) to our buyers (bkey = country|norm_name).

    import buyer_match
    ref = buyer_match.Reference.load()          # our buyers + national ids (buyer_ids.py) + city/NUTS hints
    m = buyer_match.match(df, "country", "name", id_col="nip", ref=ref)
    # -> DataFrame (same index as df): bkey, method, score, is_match

Stages, first hit wins:
  1. id      exact national id (normalised with buyer_ids.norm_id) in buyer_ids.parquet, same country
  2. name    exact load.norm_name
  3. paren   the same after dropping a trailing "(...)" on either side
  4. fuzzy   best rapidfuzz candidate in the same country (is_match=False: a candidate only, to be adjudicated)
Only stages 1-3 are matches. `candidates()` returns the top-k fuzzy candidates for LLM / human review.
"""
import os
import re
import sys

import pandas as pd
from rapidfuzz import fuzz, process

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import load  # noqa: E402
from buyer_ids import IDS_CACHE, DATA_DIR, norm_id  # noqa: E402

_PAREN = re.compile(r"\s*\([^()]*\)\s*$")
FUZZY_MIN = 60


def strip_paren(s):
    return load.norm_name(_PAREN.sub("", s)) if isinstance(s, str) else None


class Reference:
    """Our buyers: one row per bkey with a display name and hints, plus the id -> bkey index."""

    def __init__(self, buyers, ids=None):
        self.buyers = buyers.set_index("bkey")
        self.ids = ids if ids is not None else pd.DataFrame(columns=["bkey", "country", "id_norm", "n_notices"])
        self.by_name = {}
        self.by_paren = {}
        for bk, c in zip(self.buyers.index, self.buyers["country"]):
            nm = bk.split("|", 1)[1]
            self.by_name[(c, nm)] = bk
            self.by_paren.setdefault((c, strip_paren(nm) or nm), bk)
        idx = self.ids.sort_values("n_notices", ascending=False).drop_duplicates(["country", "id_norm"])
        self.by_id = {(c, i): bk for c, i, bk in zip(idx["country"], idx["id_norm"], idx["bkey"])}
        self.choices = {c: g for c, g in self.buyers.reset_index().groupby("country")}

    @classmethod
    def load(cls, data_dir=DATA_DIR, ids_cache=IDS_CACHE):
        n = load.load(data_dir)
        n = n.dropna(subset=["bkey"])
        g = n.groupby("bkey")
        buyers = pd.DataFrame({
            "country": g["country"].first(),
            "name": g["buyer"].agg(lambda s: s.value_counts().index[0]),
            "nuts": g["nuts"].agg(lambda s: s.dropna().str[:5].value_counts().index[0] if s.notna().any() else None),
            "n_notices": g.size(),
        }).reset_index()
        ids = None
        p = os.path.join(ids_cache, "buyer_ids.parquet")
        if not os.path.exists(p):
            p = os.path.join(ids_cache, "buyer_ids_PL.parquet")
        if os.path.exists(p):
            ids = pd.read_parquet(p)
        cp = os.path.join(ids_cache, "buyer_cities.parquet")
        if os.path.exists(cp):
            c = pd.read_parquet(cp).sort_values("n_notices", ascending=False).drop_duplicates("bkey")
            buyers = buyers.merge(c[["bkey", "city"]], on="bkey", how="left")
        else:
            buyers["city"] = None
        buyers["hint"] = [", ".join(x for x in (c, nu) if isinstance(x, str) and x)
                          for c, nu in zip(buyers["city"], buyers["nuts"])]
        return cls(buyers, ids)

    def candidates(self, name, country, k=5):
        """Top-k fuzzy candidates in the same country: list of dicts bkey, name, hint, score."""
        g = self.choices.get(country)
        q = load.norm_name(name)
        if g is None or not q:
            return []
        keys = [b.split("|", 1)[1] for b in g["bkey"]]
        res = process.extract(q, keys, scorer=_score, limit=k)
        return [{"bkey": g["bkey"].iat[i], "name": g["name"].iat[i], "hint": g["hint"].iat[i], "score": round(s, 1)}
                for _, s, i in res]


def _score(a, b, **kw):
    # token_set_ratio alone over-rewards a short name contained in a long one ("gmina x" vs "gmina x osrodek ...")
    return 0.5 * fuzz.token_set_ratio(a, b, **kw) + 0.5 * fuzz.token_sort_ratio(a, b, **kw)


def match(df, country_col, name_col, id_col=None, ref=None):
    """-> DataFrame[bkey, method, score, is_match] aligned on df.index."""
    ref = ref or Reference.load()
    out = []
    for c, nm, raw in zip(df[country_col], df[name_col], df[id_col] if id_col else [None] * len(df)):
        bk, method, score = None, None, None
        if raw is not None and isinstance(raw, str) and raw.strip():
            i, _ = norm_id(raw, c)
            if i and (c, i) in ref.by_id:
                bk, method, score = ref.by_id[(c, i)], "id", 1.0
        if bk is None:
            q = load.norm_name(nm)
            if q and (c, q) in ref.by_name:
                bk, method, score = ref.by_name[(c, q)], "name", 1.0
            elif q:
                p = strip_paren(nm) or q
                if (c, p) in ref.by_paren:
                    bk, method, score = ref.by_paren[(c, p)], "paren", 0.95
        if bk is None:
            cand = ref.candidates(nm, c, k=1)
            if cand and cand[0]["score"] >= FUZZY_MIN:
                bk, method, score = cand[0]["bkey"], "fuzzy", cand[0]["score"] / 100
        out.append((bk, method, score))
    res = pd.DataFrame(out, columns=["bkey", "method", "score"], index=df.index)
    res["is_match"] = res["method"].isin(["id", "name", "paren"])
    return res
