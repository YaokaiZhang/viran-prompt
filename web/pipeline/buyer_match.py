"""Match external buyer records (procurement plans, funding lists, ...) to our buyers (bkey = country|norm_name).

    import buyer_match
    ref = buyer_match.Reference.load()          # our buyers + national ids (buyer_ids.py) + city/NUTS hints
    m = buyer_match.match(df, "country", "name", id_col="nip", ref=ref)
    # -> DataFrame (same index as df): bkey, method, score, is_match

Stages, first hit wins:
  1. id      exact national id (normalised with buyer_ids.norm_id) in buyer_ids.parquet, same country.
             An id hit whose names disagree (token_sort_ratio < ID_NAME_MIN) becomes `id_unit`, not a match:
             in Poland schools, care homes and road boards of one municipality share the municipality's NIP,
             so the id says "same legal entity", not "same buyer". Those go to adjudication too.
  2. name    exact load.norm_name, or the same after folding letters NFKD keeps (ł->l, ø->o, ß->ss, ...)
  3. paren   the same after dropping a trailing "(...)" on either side
  4. fuzzy   best rapidfuzz candidate in the same country (is_match=False: a candidate only, to be adjudicated)
Only id, name and paren are matches (is_match=True). `name_sim` is the 0-100 similarity to the chosen bkey. `candidates()` returns the top-k fuzzy candidates for LLM / human review.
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
ID_NAME_MIN = 70
_FOLD = str.maketrans({"ł": "l", "đ": "d", "ø": "o", "æ": "ae", "ß": "ss", "ı": "i", "ħ": "h", "þ": "th", "ð": "d"})


def fold(s):
    """norm_name plus the letters NFKD does not decompose (Polish ł is the common case)."""
    return s.translate(_FOLD) if isinstance(s, str) else None


def strip_paren(s):
    return load.norm_name(_PAREN.sub("", s)) if isinstance(s, str) else None


class Reference:
    """Our buyers: one row per bkey with a display name and hints, plus the id -> bkey index."""

    def __init__(self, buyers, ids=None):
        self.buyers = buyers.set_index("bkey")
        self.ids = ids if ids is not None else pd.DataFrame(columns=["bkey", "country", "id_norm", "n_notices"])
        self.by_name = {}
        self.by_paren = {}
        order = self.buyers.sort_values("n_notices", ascending=False) if "n_notices" in self.buyers else self.buyers
        for bk, c in zip(order.index, order["country"]):
            nm = bk.split("|", 1)[1]
            self.by_name.setdefault((c, nm), bk)
            self.by_name.setdefault((c, fold(nm)), bk)
            self.by_paren.setdefault((c, fold(strip_paren(nm) or nm)), bk)
        idx = self.ids.sort_values("n_notices", ascending=False).drop_duplicates(["country", "id_norm"])
        self.by_id = {(c, i): bk for c, i, bk in zip(idx["country"], idx["id_norm"], idx["bkey"])}
        self.id_bkeys = self.ids.groupby(["country", "id_norm"])["bkey"].agg(list).to_dict()
        self.choices = {c: g for c, g in self.buyers.reset_index().groupby("country")}

    @classmethod
    def load(cls, data_dir=DATA_DIR, ids_cache=IDS_CACHE):
        n = load.load(data_dir)
        n = n.dropna(subset=["bkey"])
        g = n.groupby("bkey")
        buyers = pd.DataFrame({
            "country": g["country"].first(),
            "name": g["buyer"].agg(lambda s: s.value_counts().index[0]),
            "nuts": g["nuts"].agg(lambda s: (lambda v: v.value_counts().index[0] if len(v) else None)(
                s.dropna().str[:5][s.dropna().str.len() > 2])),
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
        # town when known; the region code only as a fallback (PL sources mix NUTS and TERYT-style "PLxx" codes)
        buyers["hint"] = [c if isinstance(c, str) and c else (f"NUTS {nu}" if isinstance(nu, str) and nu else "")
                          for c, nu in zip(buyers["city"], buyers["nuts"])]
        return cls(buyers, ids)

    def candidates(self, name, country, k=5):
        """Top-k fuzzy candidates in the same country: list of dicts bkey, name, hint, score."""
        g = self.choices.get(country)
        q = load.norm_name(name)
        if g is None or not q:
            return []
        q = fold(q)
        keys = [fold(b.split("|", 1)[1]) for b in g["bkey"]]
        res = process.extract(q, keys, scorer=_score, limit=k)
        return [{"bkey": g["bkey"].iat[i], "name": g["name"].iat[i], "hint": g["hint"].iat[i], "score": round(s, 1)}
                for _, s, i in res]


def _score(a, b, **kw):
    # token_set_ratio alone over-rewards a short name contained in a long one ("gmina x" vs "gmina x osrodek ...")
    return 0.5 * fuzz.token_set_ratio(a, b, **kw) + 0.5 * fuzz.token_sort_ratio(a, b, **kw)


def match(df, country_col, name_col, id_col=None, ref=None):
    """-> DataFrame[bkey, method, score, name_sim, id_bkey, is_match] aligned on df.index."""
    ref = ref or Reference.load()
    out = []
    for c, nm, raw in zip(df[country_col], df[name_col], df[id_col] if id_col else [None] * len(df)):
        bk, method, score = None, None, None
        q = fold(load.norm_name(nm))
        id_hit = None
        if raw is not None and isinstance(raw, str) and raw.strip():
            i, _ = norm_id(raw, c)
            if i and (c, i) in ref.id_bkeys:
                hits = ref.id_bkeys[(c, i)]  # all bkeys sharing this id: take the most similar name
                # token_sort (length-sensitive): "miasto poznan dom pomocy ..." must not pass for "miasto poznan"
                sims = [(fuzz.token_sort_ratio(q or "", fold(b.split("|", 1)[1])), b) for b in hits]
                s_, b_ = max(sims)
                id_hit = b_
                bk, method, score = (b_, "id", 1.0) if s_ >= ID_NAME_MIN else (b_, "id_unit", s_ / 100)
        if method != "id":
            if q and (c, q) in ref.by_name:
                bk, method, score = ref.by_name[(c, q)], "name", 1.0
            elif q and (c, fold(strip_paren(nm)) or q) in ref.by_paren:
                bk, method, score = ref.by_paren[(c, fold(strip_paren(nm)) or q)], "paren", 0.95
        if bk is None:
            cand = ref.candidates(nm, c, k=1)
            if cand and cand[0]["score"] >= FUZZY_MIN:
                bk, method, score = cand[0]["bkey"], "fuzzy", cand[0]["score"] / 100
        sim = round(_score(q or "", fold(bk.split("|", 1)[1])), 1) if bk else None
        out.append((bk, method, score, sim, id_hit))
    res = pd.DataFrame(out, columns=["bkey", "method", "score", "name_sim", "id_bkey"], index=df.index)
    res["is_match"] = res["method"].isin(["id", "name", "paren"])
    return res
