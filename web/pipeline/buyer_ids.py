"""National registration IDs of our buyers, from TED v3 (no key): eForms BT-501 `buyer-identifier`.

    DATA_DIR=... IDS_CACHE=... python web/pipeline/buyer_ids.py            # Poland first, then all other countries
    python web/pipeline/buyer_ids.py --countries PL,DE                       # a subset

- Buyers are the dataset's (country, buyer name) pairs in EU/EEA countries (ted_history.buyer_list), which are
  also the buyers of the TED caches (bkey = country|load.norm_name(name)).
- One query per buyer name: buyer-name="<name>" AND buyer-country=<ISO3>, newest first, one page of
  `LIMIT` notices (the ID rarely changes, so recent notices are enough). Fields asked: publication number, buyer
  names, buyer identifiers and buyer cities. No contact fields (person names, e-mails, phones) are requested.
- A notice's IDs are tied to our buyer only when its buyer name normalises to the bkey (a trailing "(...)" on the
  TED name is ignored). With several buyers on one notice (joint procurement), names and IDs are paired by
  position when the lists have the same length, otherwise the notice is skipped.
  Older (pre-eForms) notices carry `buyer-identifier` too when the national ID field was filled in.
- Raw responses are cached gzipped under $IDS_CACHE/raw/<CC>/.
- The dataset's own `buyer_id` (national portals: e-Zamowienia NIP, HILMA Y-tunnus, Doffin orgnr, ...) is added
  for sources whose ids look national (id_kind != OTHER); TED rows in the dataset carry no usable buyer_id.
- Output: $IDS_CACHE/buyer_ids.parquet with bkey, country, id_raw, id_norm, id_kind, n_notices, src (one row per
  (bkey, id_norm); id_raw = most frequent raw spelling; src = "ted", "dataset" or "ted+dataset"), plus buyer_ids_PL.parquet written as soon as Poland is
  done, and buyer_cities.parquet (bkey, city, n_notices) used as a matching hint.
Organisation IDs are kept in the scratchpad only; they are never shown on the site.
"""
import argparse
import gzip
import hashlib
import json
import os
import re
import sys
import time
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor, as_completed

import pandas as pd

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import load  # noqa: E402
import ted_history as th  # noqa: E402

SCRATCH = th.SCRATCH
DATA_DIR = os.environ.get("DATA_DIR", os.path.join(SCRATCH, "hf"))
IDS_CACHE = os.environ.get("IDS_CACHE", os.path.join(SCRATCH, "ids_cache"))
THREADS = int(os.environ.get("THREADS", "6"))
LIMIT = int(os.environ.get("IDS_LIMIT", "100"))
FIELDS = ["publication-number", "publication-date", "buyer-name", "organisation-name-buyer",
          "buyer-identifier", "organisation-identifier-buyer", "buyer-city", "organisation-city-buyer"]
_PAREN = re.compile(r"\s*\([^()]*\)\s*$")


# ---------------------------------------------------------------- normalisation

_LABEL = re.compile(r"^\s*(NIP|REGON|KRS|SIRET|SIREN|CIF|NIF|NIPC|VAT|USt-?IdNr\.?|P\.?\s*IVA|C\.?F\.?|CVR|KVK|OIB|"
                    r"I[CČ]O|EIK|CUI|AFM|ΑΦΜ|Y-tunnus|org\.?\s*nr\.?|organisasjonsnummer|BTW|KBO|CRO)\b\s*[:.\-]?\s*",
                    re.I)
_LABEL_KIND = {"nip": "NIP", "regon": "REGON", "krs": "KRS", "siret": "SIRET", "siren": "SIREN", "cif": "CIF",
               "nif": "NIF", "nipc": "NIPC", "vat": "VAT", "cvr": "CVR", "kvk": "KVK", "oib": "OIB", "ico": "ICO",
               "ičo": "ICO", "eik": "EIK", "cui": "CUI", "afm": "AFM", "αφμ": "AFM", "y-tunnus": "Y-TUNNUS",
               "btw": "VAT", "kbo": "KBO", "cro": "CRO"}
VAT_PREFIX = {"EL": ("EL", "GR")}
# (country, length of the normalised id) -> kind, for ids without a label
KIND_BY_LEN = {
    ("PL", 10): "NIP", ("PL", 9): "REGON", ("PL", 14): "REGON",
    ("FR", 14): "SIRET", ("FR", 9): "SIREN", ("FR", 11): "VAT",
    ("IT", 11): "PIVA/CF", ("ES", 9): "CIF", ("PT", 9): "NIPC", ("SE", 10): "ORGNR", ("NO", 9): "ORGNR",
    ("FI", 8): "Y-TUNNUS", ("DK", 8): "CVR", ("NL", 8): "KVK", ("NL", 20): "OIN", ("NL", 12): "VAT",
    ("BE", 10): "KBO", ("CZ", 8): "ICO", ("SK", 8): "ICO", ("HU", 11): "ADOSZAM", ("HU", 8): "ADOSZAM",
    ("HR", 11): "OIB", ("EE", 8): "REGISTRIKOOD", ("LT", 9): "JAR", ("LV", 11): "REGNR", ("BG", 9): "EIK",
    ("BG", 13): "EIK", ("SI", 8): "DAVCNA", ("SI", 10): "MATICNA", ("SI", 7): "MATICNA", ("EL", 9): "AFM",
    ("AT", 9): "UID/FN", ("DE", 9): "VAT", ("CY", 9): "VAT", ("LU", 8): "VAT", ("MT", 8): "VAT",
}


def nip_ok(d):
    if not re.fullmatch(r"\d{10}", d):
        return False
    w = [6, 5, 7, 2, 3, 4, 5, 6, 7]
    return sum(int(a) * b for a, b in zip(d, w)) % 11 == int(d[9])


def regon_ok(d):
    if not d.isdigit():
        return False
    if len(d) == 9:
        w = [8, 9, 2, 3, 4, 5, 6, 7]
    elif len(d) == 14:
        w = [2, 4, 8, 5, 0, 9, 7, 3, 6, 1, 2, 4, 8]
    else:
        return False
    return sum(int(a) * b for a, b in zip(d, w)) % 11 % 10 == int(d[-1])


def norm_id(raw, country):
    """-> (id_norm, id_kind) or (None, None). id_norm is upper-case alnum, country prefix stripped."""
    if not isinstance(raw, str) or not raw.strip():
        return None, None
    s, kind = raw.strip(), None
    m = _LABEL.match(s)
    if m:
        lab = re.sub(r"[\s.]", "", m.group(1)).lower()
        kind = _LABEL_KIND.get(lab) or ("VAT" if lab.startswith("ust") else "PIVA/CF" if lab in ("piva", "cf")
                                         else "ORGNR" if lab.startswith("org") else lab.upper())
        s = s[m.end():]
    s = re.sub(r"[^0-9A-Za-z]", "", s).upper()
    for p in VAT_PREFIX.get(country, (country,)):
        rest = s[len(p):]
        if s.startswith(p) and len(rest) > 5 and (rest[0].isdigit() or (country, len(rest)) in KIND_BY_LEN):
            s = rest
            kind = kind or ("NIP" if country == "PL" else KIND_BY_LEN.get((country, len(s)), "VAT"))
            break
    if country == "PL":
        s = re.sub(r"\D", "", s) if re.fullmatch(r"[0-9A-Z]*\d{9,}[0-9A-Z]*", s) else s
        if kind is None:
            if len(s) == 10:
                kind = "NIP" if nip_ok(s) else ("KRS" if s.startswith("000") else "NIP?")
            elif len(s) in (9, 14):
                kind = "REGON" if regon_ok(s) else "REGON?"
    if len(s) < 4 or not re.search(r"\d", s):
        return None, None
    if kind is None and country == "RO" and re.fullmatch(r"\d{2,10}", s):
        kind = "CUI"
    if kind is None:
        kind = KIND_BY_LEN.get((country, len(s)))
        if kind is None and country == "DE" and re.fullmatch(r"\d{2,12}[0-9A-Z]*\d{2}", s) and "-" in raw:
            kind = "LEITWEG"
        kind = kind or "OTHER"
    return s, kind


# ---------------------------------------------------------------- fetching


def _cache_path(country, name):
    h = hashlib.sha1(f"{country}|{name}".encode()).hexdigest()[:16]
    return os.path.join(IDS_CACHE, "raw", country, f"{h}.json.gz")


def fetch(country, name):
    path = _cache_path(country, name)
    if os.path.exists(path):
        with gzip.open(path, "rt", encoding="utf-8") as f:
            return json.load(f)
    nm = re.sub(r'["\\]+', " ", name).strip()
    q = f'buyer-name="{nm}" AND buyer-country={th.ISO3[country]} SORT BY publication-date DESC'
    d = th._post({"query": q, "fields": FIELDS, "limit": LIMIT, "page": 1, "paginationMode": "PAGE_NUMBER"})
    keep = []
    for n in d.get("notices", []):
        n = {k: v for k, v in n.items() if k in FIELDS}
        for k in ("buyer-city",):  # multilingual copies of the same city: keep one language
            v = n.get(k)
            if isinstance(v, dict) and v:
                n[k] = {"x": next(iter(v.values()))}
        keep.append(n)
    rec = {"country": country, "buyer": name, "query": q, "total": d.get("totalNoticeCount", 0),
           "fetched_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "notices": keep}
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = path + ".tmp"
    with gzip.open(tmp, "wt", encoding="utf-8") as f:
        json.dump(rec, f, ensure_ascii=False)
    os.replace(tmp, path)
    return rec


def _lists(v):
    """{'pol': [...], 'eng': [...]} or [...] -> list of per-language lists."""
    if isinstance(v, dict):
        return [x if isinstance(x, list) else [x] for x in v.values()]
    if isinstance(v, list):
        return [v]
    return [[v]] if v else []


def _match(nm, target):
    return load.norm_name(nm) == target or load.norm_name(_PAREN.sub("", nm or "")) == target


def extract(rec, target):
    """-> (Counter raw_id -> n notices, Counter city -> n notices) for notices whose buyer is `target`."""
    ids, cities = Counter(), Counter()
    for n in rec["notices"]:
        ids_l = n.get("organisation-identifier-buyer") or n.get("buyer-identifier") or []
        city_l = n.get("organisation-city-buyer") or []
        names = _lists(n.get("organisation-name-buyer")) or _lists(n.get("buyer-name"))
        got_i, got_c = set(), set()
        for lang in names:
            if not any(_match(x, target) for x in lang):
                continue
            if len(lang) == 1:
                got_i.update(ids_l if len(ids_l) == 1 else [])
                got_c.update(city_l if len(city_l) == 1 else [])
                if len(ids_l) > 1 and len(set(ids_l)) == 1:
                    got_i.add(ids_l[0])
            else:
                for i, x in enumerate(lang):
                    if _match(x, target):
                        if len(ids_l) == len(lang):
                            got_i.add(ids_l[i])
                        if len(city_l) == len(lang):
                            got_c.add(city_l[i])
        if not got_i and not got_c:  # pre-eForms: buyer-identifier / buyer-city with a single buyer
            bn = _lists(n.get("buyer-name"))
            if bn and all(len(x) == 1 for x in bn) and any(_match(x[0], target) for x in bn):
                bi = n.get("buyer-identifier") or []
                if len(set(bi)) == 1:
                    got_i.add(bi[0])
                bc = _lists(n.get("buyer-city"))
                if bc and len(bc[0]) == 1:
                    got_c.add(bc[0][0])
        ids.update(x for x in got_i if isinstance(x, str) and x.strip())
        cities.update(x for x in got_c if isinstance(x, str) and x.strip())
    return ids, cities


# ---------------------------------------------------------------- tables


def run_country(bl, country):
    sub = bl[bl["country"] == country]
    id_rows, city_rows, errors = [], [], 0
    with ThreadPoolExecutor(THREADS) as ex:
        futs = {ex.submit(fetch, r.country, r.buyer): r for r in sub.itertuples()}
        for f in as_completed(futs):
            r = futs[f]
            try:
                rec = f.result()
            except Exception as e:  # noqa: BLE001
                errors += 1
                print(f"ERROR {r.country} {r.buyer[:60]!r}: {e}", flush=True)
                continue
            ids, cities = extract(rec, load.norm_name(r.buyer))
            for raw, k in ids.items():
                id_rows.append({"bkey": r.bkey, "country": country, "id_raw": raw, "n": k})
            for c, k in cities.items():
                city_rows.append({"bkey": r.bkey, "city": c.strip(), "n_notices": k})
    ids = pd.DataFrame(id_rows, columns=["bkey", "country", "id_raw", "n"])
    if len(ids):
        nk = ids["id_raw"].map(lambda x: norm_id(x, country))
        ids["id_norm"], ids["id_kind"] = nk.str[0], nk.str[1]
        ids = ids.dropna(subset=["id_norm"])
        ids = (ids.sort_values("n", ascending=False)
               .groupby(["bkey", "id_norm"])
               .agg(country=("country", "first"), id_raw=("id_raw", "first"), id_kind=("id_kind", "first"),
                    n_notices=("n", "sum")).reset_index())
    ids = ids.reindex(columns=["bkey", "country", "id_raw", "id_norm", "id_kind", "n_notices"])
    cities = pd.DataFrame(city_rows, columns=["bkey", "city", "n_notices"])
    if len(cities):
        cities = cities.groupby(["bkey", "city"], as_index=False)["n_notices"].sum()
    return ids, cities, sub["bkey"].nunique(), errors


def dataset_ids(n):
    """National ids the dataset's non-TED sources carry in buyer_id -> rows like run_country's."""
    import duckdb
    path = os.path.join(DATA_DIR, "notices.parquet").replace("'", "''")
    d = duckdb.sql(f"""SELECT country, buyer_name buyer, buyer_id id_raw, count(*) n FROM '{path}'
                       WHERE buyer_id IS NOT NULL AND source <> 'ted' GROUP BY ALL""").df()
    d["bkey"] = d["country"] + "|" + d["buyer"].map(load.norm_name)
    nk = [norm_id(r, c) for r, c in zip(d["id_raw"], d["country"])]
    d["id_norm"], d["id_kind"] = [x[0] for x in nk], [x[1] for x in nk]
    d = d.dropna(subset=["id_norm", "bkey"])
    return d[d["id_kind"].ne("OTHER") & d["bkey"].isin(set(n["bkey"]))]


def combine(ted, ds):
    ted = ted.assign(src="ted")
    ds = (ds.sort_values("n", ascending=False).groupby(["bkey", "id_norm"])
          .agg(country=("country", "first"), id_raw=("id_raw", "first"), id_kind=("id_kind", "first"),
               n_notices=("n", "sum")).reset_index().assign(src="dataset"))
    a = pd.concat([ted, ds], ignore_index=True)
    out = (a.sort_values("n_notices", ascending=False).groupby(["bkey", "id_norm"])
           .agg(country=("country", "first"), id_raw=("id_raw", "first"), id_kind=("id_kind", "first"),
                n_notices=("n_notices", "sum"), src=("src", lambda s: "+".join(sorted(set(s)))))
           .reset_index())
    out["src"] = out["src"].replace({"dataset+ted": "ted+dataset"})
    return out[["bkey", "country", "id_raw", "id_norm", "id_kind", "n_notices", "src"]]


def coverage(ids, bl):
    tot = bl.groupby("country")["bkey"].nunique()
    got = ids.groupby("country")["bkey"].nunique().reindex(tot.index).fillna(0).astype(int)
    out = pd.DataFrame({"bkeys": tot, "with_id": got})
    out["share"] = (out["with_id"] / out["bkeys"]).round(3)
    return out.sort_values("bkeys", ascending=False)


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--countries", default="", help="comma-separated country codes (default: all, PL first)")
    a = ap.parse_args()
    n = load.load(DATA_DIR)
    bl = th.buyer_list(n)
    countries = [c for c in a.countries.split(",") if c] or (["PL"] + sorted(set(bl["country"]) - {"PL"}))
    bl = bl[bl["country"].isin(countries)]
    os.makedirs(IDS_CACHE, exist_ok=True)
    ds = dataset_ids(n)
    ds = ds[ds["country"].isin(countries)]
    all_ids, all_cities, t0 = [], [], time.time()
    for c in countries:
        ids, cities, nb, err = run_country(bl, c)
        ids = combine(ids, ds[ds["country"] == c])
        all_ids.append(ids)
        all_cities.append(cities)
        print(f"{c}: {ids['bkey'].nunique()}/{nb} bkeys with an id, {len(ids)} rows, {err} errors, "
              f"{time.time() - t0:.0f}s", flush=True)
        if c == "PL":
            ids.to_parquet(os.path.join(IDS_CACHE, "buyer_ids_PL.parquet"), index=False)
            print("wrote buyer_ids_PL.parquet", flush=True)
    ids = pd.concat(all_ids, ignore_index=True)
    ids.to_parquet(os.path.join(IDS_CACHE, "buyer_ids.parquet"), index=False)
    pd.concat(all_cities, ignore_index=True).to_parquet(os.path.join(IDS_CACHE, "buyer_cities.parquet"), index=False)
    cov = coverage(ids, bl)
    cov["with_ted_id"] = coverage(ids[ids["src"].str.contains("ted")], bl)["with_id"]
    cov.to_csv(os.path.join(IDS_CACHE, "coverage.csv"))
    multi_id = ids.groupby("bkey")["id_norm"].nunique()
    multi_bk = ids.groupby(["country", "id_norm"])["bkey"].nunique()
    print(cov.to_string())
    print(f"total {cov['with_id'].sum()}/{cov['bkeys'].sum()} bkeys; bkeys with >1 id: {(multi_id > 1).sum()}; "
          f"ids with >1 bkey: {(multi_bk > 1).sum()}", flush=True)


if __name__ == "__main__":
    main()
