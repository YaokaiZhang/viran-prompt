"""Pre-dataset history from the open TED API (v3, no key): every buyer in the dataset, notices 2017-01-01 .. 2025-11-30.

The dataset's own TED copy starts in Dec 2025, so most (buyer, CPV division) pairs have no past. This step asks
TED for each buyer's earlier notices so PIN / RELAUNCH / EXPIRY / CADENCE can see real history.

    DATA_DIR=/path/with/notices.parquet CACHE_DIR=/somewhere/outside/the/repo python web/pipeline/ted_history.py
    # recent window, same buyers, rows kept even when the dataset has the notice (dedupe on `ref` downstream):
    python web/pipeline/ted_history.py --from 2025-12-01 --to 2026-11-27 --out ted_2026.parquet --source ted_live

- One query per distinct (country, buyer name) of an EU/EEA country:
  buyer-name="<name>" AND buyer-country=<ISO3> AND publication-date>=20170101 AND publication-date<=20251130
  (newest first, so the MAX_PAGES cap drops the oldest notices). TED matches the name as a phrase (so "Odense Kommune" also returns "Odense Kommune, By- og Kulturforvaltningen").
  Rows are kept only when a TED buyer name equals the dataset name after load.norm_name (a trailing "(...)"
  on the TED name is ignored), so bkey means the same organisation as in the dataset.
- Raw responses (minus the `links` block, which is derived from the publication number, and with notice
  titles cut to English) are cached gzipped per buyer under $CACHE_DIR/raw, so re-runs are free.
- Output: $CACHE_DIR/ted_history.parquet with the columns load.load() produces (source='ted_archive').
  Rows whose ref is already in the dataset are dropped, so the table can be concatenated with load.load().
  With --keep-dataset-dupes (implied by any --source other than ted_archive) those rows are kept and flagged
  `in_dataset`; `ref` is "ted:<CC>:<publication number>", the dataset's own TED ref format, and `pub` holds the
  bare publication number.
- Never requests contact fields or winner names (winners can be natural persons); `winners` is always [].
"""
import gzip
import hashlib
import json
import os
import random
import re
import sys
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed

import numpy as np
import pandas as pd

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import load  # noqa: E402


API = "https://api.ted.europa.eu/v3/notices/search"
SCRATCH = "/tmp/claude-0/-home-user-viran-prompt/cb198116-8bec-5130-afbb-4f1607772e2c/scratchpad"
DATA_DIR = os.environ.get("DATA_DIR", os.path.join(SCRATCH, "hf"))
CACHE_DIR = os.environ.get("CACHE_DIR", os.path.join(SCRATCH, "ted_cache"))
THREADS = int(os.environ.get("THREADS", "6"))
LIMIT = 250
MAX_PAGES = int(os.environ.get("MAX_PAGES", "20"))  # 5,000 notices per buyer name; only generic phrase matches hit it
DEFAULT_FROM, DEFAULT_TO = "20170101", "20251130"
DATE_FROM, DATE_TO = DEFAULT_FROM, DEFAULT_TO  # set by main() from --from / --to
SOURCE = "ted_archive"

# Dataset country code -> TED buyer-country (ISO 3166-1 alpha-3). EU + EEA only (no GB, CH, INTL).
ISO3 = {"AT": "AUT", "BE": "BEL", "BG": "BGR", "CY": "CYP", "CZ": "CZE", "DE": "DEU", "DK": "DNK", "EE": "EST",
        "EL": "GRC", "ES": "ESP", "FI": "FIN", "FR": "FRA", "HR": "HRV", "HU": "HUN", "IE": "IRL", "IT": "ITA",
        "LT": "LTU", "LU": "LUX", "LV": "LVA", "MT": "MLT", "NL": "NLD", "PL": "POL", "PT": "PRT", "RO": "ROU",
        "SE": "SWE", "SI": "SVN", "SK": "SVK", "IS": "ISL", "NO": "NOR", "LI": "LIE"}

FIELDS = [
    "publication-number", "publication-date", "notice-type", "form-type", "notice-subtype", "procedure-type",
    "procedure-identifier", "buyer-name", "buyer-country", "main-classification-proc", "classification-cpv",
    "place-of-performance", "notice-title", "identifier-lot",
    "contract-duration-start-date-lot", "contract-duration-end-date-lot", "contract-duration-period-lot",
    "winner-decision-date", "contract-conclusion-date", "BT-142-LotResult",
    "estimated-value-proc", "estimated-value-cur-proc", "total-value", "total-value-cur",
    "result-value-notice", "result-value-cur-notice", "eu-fund-lot",
]

# TED procedure-type -> dataset procedure_type
PT = {"open": "open", "restricted": "restricted", "neg-w-call": "negotiated", "neg-wo-call": "direct_award",
      "comp-dial": "competitive_dialogue", "innovation": "innovation_partnership", "comp-tend": "other",
      "oth-single": "other", "oth-mult": "other"}


def _post(body, tries=7):
    data = json.dumps(body).encode()
    for k in range(tries):
        try:
            req = urllib.request.Request(API, data=data, headers={"Content-Type": "application/json",
                                                                  "Accept": "application/json"})
            with urllib.request.urlopen(req, timeout=90) as r:
                d = json.load(r)
            if d.get("timedOut"):
                raise TimeoutError("TED search timed out")
            return d
        except urllib.error.HTTPError as e:
            if e.code == 400:  # bad query: retrying will not help
                raise ValueError(e.read().decode(errors="replace")[:500])
            err = e
        except Exception as e:  # noqa: BLE001  (timeouts, resets)
            err = e
        time.sleep(min(120, 2 ** k * 2) + random.random())
    raise RuntimeError(f"giving up after {tries} tries: {err}")


def _slim(n):
    n = dict(n)
    n.pop("links", None)
    t = n.get("notice-title")
    if isinstance(t, dict):
        n["notice-title"] = {"eng": t["eng"]} if "eng" in t else dict(list(t.items())[:1])
    return n


def query_for(country, name):
    nm = re.sub(r'["\\]+', " ", name).strip()
    return (f'buyer-name="{nm}" AND buyer-country={ISO3[country]} '
            f"AND publication-date>={DATE_FROM} AND publication-date<={DATE_TO} SORT BY publication-date DESC")


def cache_path(country, name):
    h = hashlib.sha1(f"{country}|{name}".encode()).hexdigest()[:16]
    sub = "raw" if (DATE_FROM, DATE_TO) == (DEFAULT_FROM, DEFAULT_TO) else f"raw_{DATE_FROM}_{DATE_TO}"
    return os.path.join(CACHE_DIR, sub, country, f"{h}.json.gz")


def fetch_buyer(country, name):
    """All TED notices for one buyer name (cached). Returns the cache record."""
    path = cache_path(country, name)
    if os.path.exists(path):
        with gzip.open(path, "rt", encoding="utf-8") as f:
            return json.load(f), True
    q = query_for(country, name)
    notices, total, page = [], 0, 1
    while True:
        d = _post({"query": q, "fields": FIELDS, "limit": LIMIT, "page": page, "paginationMode": "PAGE_NUMBER"})
        got = d.get("notices", [])
        total = d.get("totalNoticeCount", 0)
        notices += [_slim(x) for x in got]
        if len(got) < LIMIT or page * LIMIT >= total or page >= MAX_PAGES:
            break
        page += 1
        time.sleep(0.2)
    rec = {"country": country, "buyer": name, "query": q, "total": total, "pages": page,
           "truncated": total > len(notices), "fetched_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
           "notices": notices}
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = path + ".tmp"
    with gzip.open(tmp, "wt", encoding="utf-8") as f:
        json.dump(rec, f, ensure_ascii=False)
    os.replace(tmp, path)
    return rec, False

# ---------------------------------------------------------------- mapping


_PAREN = re.compile(r"\s*\([^()]*\)\s*$")


def _names(n):
    return [x for v in (n.get("buyer-name") or {}).values() for x in (v if isinstance(v, list) else [v])]


def name_match(n, target):
    """'exact' if a TED buyer name normalises to the dataset name, 'paren' if it does after dropping a trailing (...)."""
    kinds = set()
    for x in _names(n):
        if load.norm_name(x) == target:
            kinds.add("exact")
        elif load.norm_name(_PAREN.sub("", x)) == target:
            kinds.add("paren")
    return "exact" if "exact" in kinds else ("paren" if kinds else None)


def _date(s):
    if not s:
        return pd.NaT
    if isinstance(s, list):
        s = [x for x in s if x]
        if not s:
            return pd.NaT
        return max(pd.to_datetime([x[:10] for x in s], errors="coerce"))
    return pd.to_datetime(s[:10], errors="coerce")


_UNIT_DAYS = {"DAY": 1, "WEEK": 7, "MONTH": 30.44, "YEAR": 365.25}


def _days(p):
    """contract-duration-period-lot entry ({'unit': 'MONTH', 'value': '48'}) -> days."""
    try:
        return float(p["value"]) * _UNIT_DAYS[str(p.get("unit", "")).upper()]
    except (KeyError, TypeError, ValueError):
        return None


def _first(v):
    if isinstance(v, list):
        return v[0] if v else None
    return v


def _num(v):
    v = _first(v)
    try:
        return float(v)
    except (TypeError, ValueError):
        return np.nan


def notice_type(n):
    """TED form-type / notice-type -> dataset notice_type (None = skip). Returns (t, is_veat)."""
    ft, nt = n.get("form-type"), n.get("notice-type") or ""
    if ft == "planning":
        if nt.startswith("pin-cfc"):  # PIN used as call for competition
            return "competition", False
        return "prior_info", False
    if ft == "dir-awa-pre" or nt == "veat":
        return "prior_info", True
    if ft == "competition":
        return "competition", False
    if ft == "result":
        r = n.get("BT-142-LotResult") or []
        if r and all(x == "clos-nw" for x in r):
            return "cancellation", False
        return "award", False
    if ft == "cont-modif":
        return "modification", False
    return None, False  # 'change' (corrigenda) and anything else


def to_rows(rec, bkey_norm):
    rows, skipped = [], {"no_name_match": 0, "type": 0}
    country, buyer = rec["country"], rec["buyer"]
    for n in rec["notices"]:
        kind = name_match(n, bkey_norm)
        if not kind:
            skipped["no_name_match"] += 1
            continue
        t, veat = notice_type(n)
        if t is None:
            skipped["type"] += 1
            continue
        pub = n["publication-number"]
        cpv = _first(n.get("main-classification-proc")) or _first(n.get("classification-cpv"))
        # place-of-performance mixes NUTS codes with ISO3 country codes ("NLD") and "00": keep the most detailed NUTS
        nuts = sorted((x for x in (n.get("place-of-performance") or [])
                       if isinstance(x, str) and re.match(r"^[A-Z]{2}[0-9A-Z]{0,3}$", x) and x not in ISO3.values()),
                      key=len, reverse=True)
        nuts = nuts[0] if nuts else None
        start = _date(n.get("contract-duration-start-date-lot"))
        lot_end = _date(n.get("contract-duration-end-date-lot"))
        per = [d for d in map(_days, n.get("contract-duration-period-lot") or []) if d]
        dur = int(round(max(per))) if per else None
        if dur is not None and not 0 < dur <= 40 * 366:  # placeholders such as 9999 years
            dur = None
        if pd.isna(lot_end) and dur and pd.notna(start):
            lot_end = start + pd.Timedelta(days=dur)
        awarded = _date(n.get("winner-decision-date"))
        if pd.isna(awarded):
            awarded = _date(n.get("contract-conclusion-date"))
        end = lot_end
        if pd.isna(end) and dur and pd.notna(awarded):
            end = awarded + pd.Timedelta(days=dur)
        if pd.notna(end) and not (pd.Timestamp("2000-01-01") <= end <= pd.Timestamp("2040-01-01")):
            end = pd.NaT
        if t in ("competition", "prior_info") and pd.notna(_num(n.get("estimated-value-proc"))):
            value, cur = _num(n.get("estimated-value-proc")), _first(n.get("estimated-value-cur-proc"))
        else:
            value, cur = _num(n.get("total-value")), _first(n.get("total-value-cur"))
        aval = np.nan
        if t == "award":
            av, ac = _num(n.get("result-value-notice")), _first(n.get("result-value-cur-notice"))
            if pd.isna(av):
                av, ac = _num(n.get("total-value")), _first(n.get("total-value-cur"))
            if pd.notna(av) and (ac in (None, "EUR")):
                aval = av
        title = (n.get("notice-title") or {})
        title = next(iter(title.values()), None) if isinstance(title, dict) else title
        pt = "direct_award" if veat else PT.get(n.get("procedure-type"), None if not n.get("procedure-type") else "other")
        proc = n.get("procedure-identifier") or pub
        rows.append({
            "tid": f"tedh:{proc}|{bkey_norm}", "ref": f"ted:{country}:{pub}", "pub": pub, "t": t,
            "d": pd.to_datetime(n["publication-date"][:10]), "source": SOURCE, "country": country,
            "title": title[:200] if isinstance(title, str) else None, "buyer": buyer, "pt": pt,
            "cpv": cpv, "nuts": nuts, "value": value, "currency": cur,
            "url": f"https://ted.europa.eu/en/notice/-/detail/{pub}",
            "sub": n.get("notice-subtype"), "eu_funds": "eu-funds" in (n.get("eu-fund-lot") or []),
            "has_ted_fields": True, "renewal_max": pd.NA, "lot_end": lot_end, "awarded_at": awarded,
            "dur": dur, "ted_end": pd.NaT, "bids": pd.NA, "winners": [], "award_value": aval,
            "notice_type_ted": n.get("notice-type"), "form_type_ted": n.get("form-type"), "name_match": kind,
            "end": end,
        })
    return rows, skipped


def finish(df):
    """Derived columns exactly as load.load() makes them."""
    df["d"] = pd.to_datetime(df["d"])
    for c in ["lot_end", "awarded_at", "ted_end", "end"]:
        df[c] = pd.to_datetime(df[c], errors="coerce")
    df["bkey"] = df["country"] + "|" + df["buyer"].map(load.norm_name)
    df["dv"] = df["cpv"].str[:2]
    df["grp"] = df["cpv"].str[:3]
    df["n2"] = df["nuts"].where(df["nuts"].str.len() >= 4).str[:4]
    df["renewal_max"] = df["renewal_max"].astype("Int32")
    df["dur"] = df["dur"].astype("Int64")
    df["bids"] = df["bids"].astype("Int64")
    veat = df["t"].eq("prior_info") & (df["pt"].eq("direct_award") | df["sub"].isin(load.VEAT_SUBTYPES))
    df["pin"] = df["t"].eq("prior_info") & ~veat
    return df.sort_values(["d", "ref"]).reset_index(drop=True)


def buyer_list(n):
    b = n.dropna(subset=["buyer", "country"])
    b = b[b["country"].isin(ISO3) & b["buyer"].str.strip().ne("")]
    calls = load.tender_calls(n)
    hot = set(calls.loc[(calls["d"] >= "2026-01-01"), "bkey"])
    out = b.groupby(["country", "buyer"]).agg(bkey=("bkey", "first"), k=("ref", "size")).reset_index()
    out["prio"] = out["bkey"].isin(hot)
    return out.sort_values(["prio", "k"], ascending=[False, False]).reset_index(drop=True)


def main():
    global DATE_FROM, DATE_TO, SOURCE
    import argparse
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--from", dest="date_from", default="2017-01-01", help="first publication date (YYYY-MM-DD)")
    ap.add_argument("--to", dest="date_to", default="2025-11-30", help="last publication date (YYYY-MM-DD)")
    ap.add_argument("--out", default="ted_history.parquet", help="file name under $CACHE_DIR")
    ap.add_argument("--source", default="ted_archive", help="value of the `source` column")
    ap.add_argument("--keep-dataset-dupes", action="store_true",
                    help="keep rows whose ref is already in the dataset (default for any --source but ted_archive)")
    a = ap.parse_args()
    DATE_FROM, DATE_TO = a.date_from.replace("-", ""), a.date_to.replace("-", "")
    SOURCE = a.source
    keep_dupes = a.keep_dataset_dupes or a.source != "ted_archive"
    t0 = time.time()
    n = load.load(DATA_DIR)
    bl = buyer_list(n)
    print(f"{len(bl)} buyer names to query ({bl['prio'].sum()} with 2026 calls first); cache {CACHE_DIR}", flush=True)
    rows, stats = [], {"queried": 0, "cached": 0, "with_hits": 0, "with_rows": 0, "truncated": 0, "errors": 0,
                       "no_name_match": 0, "type": 0, "raw_notices": 0}
    def work(r):
        rec, cached = fetch_buyer(r.country, r.buyer)
        rr, sk = to_rows(rec, load.norm_name(r.buyer))
        summary = {"cached": cached, "with_hits": rec["total"] > 0, "with_rows": bool(rr),
                   "truncated": rec["truncated"], "raw_notices": len(rec["notices"]), **sk}
        return summary, (pd.DataFrame(rr) if rr else None)  # small objects only: the raw record is dropped here

    nrows = 0
    with ThreadPoolExecutor(THREADS) as ex:
        futs = {ex.submit(work, r): r for r in bl.itertuples()}
        for i, f in enumerate(as_completed(futs), 1):
            r = futs.pop(f)
            try:
                summary, part = f.result()
            except Exception as e:  # noqa: BLE001
                stats["errors"] += 1
                print(f"ERROR {r.country} {r.buyer[:60]!r}: {e}", flush=True)
                continue
            stats["queried"] += 1
            for k, v in summary.items():
                stats[k] += int(v)
            if part is not None:
                rows.append(part)
                nrows += len(part)
            if i % 250 == 0:
                print(f"{i}/{len(bl)} {time.time() - t0:.0f}s rows={nrows} {stats}", flush=True)

    df = finish(pd.concat(rows, ignore_index=True))
    df = df.drop_duplicates(["ref", "bkey"])
    df["in_dataset"] = df["ref"].isin(set(n["ref"]))
    stats["in_dataset"] = int(df["in_dataset"].sum())
    if not keep_dupes:
        df = df[~df["in_dataset"]].reset_index(drop=True)
    os.makedirs(CACHE_DIR, exist_ok=True)
    out = os.path.join(CACHE_DIR, a.out)
    df.to_parquet(out, index=False)
    stats["rows"] = len(df)
    stats["wall_s"] = round(time.time() - t0)
    stats.update({"from": DATE_FROM, "to": DATE_TO, "source": SOURCE, "kept_dataset_dupes": keep_dupes})
    with open(os.path.join(CACHE_DIR, os.path.splitext(a.out)[0] + "_stats.json"), "w") as f:
        json.dump(stats, f, indent=1)
    print(f"wrote {out}: {len(df)} rows; {stats}", flush=True)


if __name__ == "__main__":
    main()
