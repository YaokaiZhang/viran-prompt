"""EU money cycle and EU-funded tender profile: two small public-statistics JSON files for the /cliff page.

Inputs (cache, never in the repo; default $MONEY_CACHE = scratchpad/money):
  cn.parquet   one row per TED contract notice 2018-2023 (from the official TED CSV bulk files on data.europa.eu,
               "TED - Contract notices <year>"): id, yr, d, cc, eu (B_EU_FUNDS), val, lots, toc, top, ...
  can.parquet  one row per award row 2018-2023 ("TED - Contract award notices 2018-2023"): cc, yr, dv, toc, top,
               eu, offers (NUMBER_OFFERS), nonaward (INFO_ON_NON_AWARD), ...
  api_eu_q.csv       TED API counts per country x quarter, 2023-Q4 .. last full quarter: all calls and eForms calls
                     with eu-fund-lot=eu-funds (columns cc,q,k,n; k in {all, eu})
  api_eu_octnov.csv  the same for the current partial quarter and the same days one year earlier
  $RRF_CACHE/rrf.json, $COH_CACHE/absorption.json   to group countries by RRF vs cohesion weight
Outputs:
  web/src/data/real/eu_cycle.json    quarterly EU-funded share of TED calls per country 2019 -> now, events, effects
  web/src/data/real/eu_profile.json  EU-funded vs other lots per country x CPV division x contract type, pooled effects

    python web/pipeline/export_money.py            # from the cache
    python web/pipeline/export_money.py --refresh  # re-count 2023-Q4..now from the TED API first (~750 queries)

Every number is an aggregate count or rate; no buyer names leave the cache.
"""
import datetime as dt
import json
import os
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor

import duckdb
import numpy as np
import pandas as pd

HERE = os.path.dirname(os.path.abspath(__file__))
SCRATCH = "/tmp/claude-0/-home-user-viran-prompt/cb198116-8bec-5130-afbb-4f1607772e2c/scratchpad"
CACHE = os.environ.get("MONEY_CACHE", os.path.join(SCRATCH, "money"))
RRF_CACHE = os.environ.get("RRF_CACHE", os.path.join(SCRATCH, "rrf_cache"))
COH_CACHE = os.environ.get("COH_CACHE", os.path.join(SCRATCH, "cohesion_cache"))
REAL = os.path.join(HERE, "..", "src", "data", "real")
API = "https://api.ted.europa.eu/v3/notices/search"
EU27 = ["AT", "BE", "BG", "CY", "CZ", "DE", "DK", "EE", "EL", "ES", "FI", "FR", "HR", "HU", "IE", "IT", "LT", "LU",
        "LV", "MT", "NL", "PL", "PT", "RO", "SE", "SI", "SK"]
ISO3 = {"AT": "AUT", "BE": "BEL", "BG": "BGR", "CY": "CYP", "CZ": "CZE", "DE": "DEU", "DK": "DNK", "EE": "EST",
        "EL": "GRC", "ES": "ESP", "FI": "FIN", "FR": "FRA", "HR": "HRV", "HU": "HUN", "IE": "IRL", "IT": "ITA",
        "LT": "LTU", "LU": "LUX", "LV": "LVA", "MT": "MLT", "NL": "NLD", "PL": "POL", "PT": "PRT", "RO": "ROU",
        "SE": "SWE", "SI": "SVN", "SK": "SVK"}
B = 2000  # bootstrap resamples
MIN_EU = 30  # a country enters a comparison only with >= MIN_EU EU-funded calls in both periods
CELL_MIN = 20  # profile cells need >= CELL_MIN EU-funded and other lots


# ---------------------------------------------------------------- TED API counts (optional refresh)
def _count(q):
    body = json.dumps({"query": q, "fields": ["publication-number"], "limit": 1}).encode()
    for i in range(5):
        try:
            req = urllib.request.Request(API, data=body, headers={"Content-Type": "application/json"})
            with urllib.request.urlopen(req, timeout=60) as r:
                return json.load(r).get("totalNoticeCount")
        except Exception:
            time.sleep(2 + 3 * i)
    return None


def _count_jobs(windows, out):
    jobs = []
    for cc, c3 in ISO3.items():
        for label, a, b in windows:
            base = (f"buyer-country={c3} AND form-type=competition "
                    f"AND publication-date>={a:%Y%m%d} AND publication-date<={b:%Y%m%d}")
            jobs += [(cc, label, "all", base), (cc, label, "eu", base + " AND eu-fund-lot=eu-funds")]
    with ThreadPoolExecutor(4) as ex:
        res = list(ex.map(lambda j: _count(j[3]), jobs))
    d = pd.DataFrame([dict(cc="GR" if j[0] == "EL" else j[0], q=j[1], k=j[2], n=r) for j, r in zip(jobs, res)])
    if d.n.isna().any():
        sys.exit(f"{int(d.n.isna().sum())} TED API counts failed; cache left unchanged")
    d.to_csv(out, index=False)


def refresh(today):
    """Full quarters 2023-Q4 .. last full quarter; then the running quarter and the same days a year earlier."""
    cur = pd.Timestamp(today).to_period("Q").start_time
    qs = pd.date_range("2023-10-01", cur - pd.offsets.QuarterBegin(1), freq="QS")
    _count_jobs([(f"{a:%Y-%m-%d}", a, a + pd.offsets.QuarterEnd(0)) for a in qs], os.path.join(CACHE, "api_eu_q.csv"))
    end = pd.Timestamp(today) - pd.Timedelta(days=1)
    prev = cur - pd.DateOffset(years=1)
    _count_jobs([(f"{cur:%Y-%m-%d}", cur, end), (f"{prev:%Y-%m-%d}", prev, end - pd.DateOffset(years=1))],
                os.path.join(CACHE, "api_eu_octnov.csv"))
    with open(os.path.join(CACHE, "api_eu_asof.txt"), "w") as f:
        f.write(f"{end:%Y-%m-%d}\n")


# ---------------------------------------------------------------- cycle
def qlabel(ts):
    ts = pd.Timestamp(ts)
    return f"{ts.year}-Q{(ts.month - 1) // 3 + 1}"


def load_cycle():
    legacy = duckdb.sql(f"""SELECT cc, date_trunc('quarter', d)::DATE q, count(*) n, sum(eu) eu
        FROM '{CACHE}/cn.parquet' WHERE d >= '2019-01-01' AND d < '2023-10-01' GROUP BY 1, 2""").df()
    legacy["src"] = "legacy"
    api = pd.read_csv(os.path.join(CACHE, "api_eu_q.csv")).pivot_table(index=["cc", "q"], columns="k", values="n").reset_index()
    api = api.rename(columns={"all": "n"})
    api = api[api.q != "2023-10-01"]  # mixed legacy / eForms quarter: the eForms flag misses the legacy notices
    api["src"] = "eforms"
    part = pd.read_csv(os.path.join(CACHE, "api_eu_octnov.csv")).pivot_table(index=["cc", "q"], columns="k", values="n").reset_index()
    part = part.rename(columns={"all": "n"})
    d = pd.concat([legacy, api[["cc", "q", "n", "eu", "src"]]], ignore_index=True)
    d["cc"] = d.cc.replace({"GR": "EL"})
    part["cc"] = part.cc.replace({"GR": "EL"})
    d["q"] = pd.to_datetime(d.q)
    part["q"] = pd.to_datetime(part.q)
    d = d[d.cc.isin(EU27)]
    part = part[part.cc.isin(EU27)]
    d["ne"] = d.n - d.eu
    part["ne"] = part.n - part.eu
    return d, part


def did(a, b, rng):
    """Pooled log change of EU-funded calls minus log change of other calls, bootstrapped over countries."""
    j = a.join(b, lsuffix="0", rsuffix="1", how="inner")
    j = j[(j.eu0 >= MIN_EU) & (j.eu1 >= MIN_EU)]
    f = lambda s: np.log(s.eu1.sum() / s.eu0.sum()) - np.log(s.ne1.sum() / s.ne0.sum())
    est = f(j)
    idx = j.index.to_numpy()
    bs = [f(j.loc[rng.choice(idx, len(idx))]) for _ in range(B)]
    lo, hi = np.percentile(bs, [2.5, 97.5])
    return {"ratio": round(float(np.exp(est)), 2), "lo": round(float(np.exp(lo)), 2), "hi": round(float(np.exp(hi)), 2),
            "n": int(len(j)), "eu_before": int(j.eu0.sum()), "eu_after": int(j.eu1.sum())}


def groups():
    with open(os.path.join(RRF_CACHE, "rrf.json")) as f:
        rrf = json.load(f)["countries"]
    with open(os.path.join(COH_CACHE, "absorption.json")) as f:
        coh = json.load(f)["countries"]
    alloc = {v["eu_code"]: v["allocation_eur"] for v in rrf.values()}
    cohe = {("EL" if k == "GR" else k): v["total_eu_eur"] for k, v in coh.items()}
    return alloc, cohe


def cycle(today):
    d, part = load_cycle()
    rng = np.random.default_rng(0)
    alloc, cohe = groups()
    # money per TED call: allocation / average yearly calls (2022, 2024, 2025) -> intensity in EUR m per call
    yearly = d[d.q.dt.year.isin([2022, 2024, 2025])].groupby("cc").n.sum() / 3
    inten = pd.DataFrame({"rrf": pd.Series(alloc), "coh": pd.Series(cohe)}).reindex(EU27)
    inten["rrf_i"] = inten.rrf / yearly / 1e6
    inten["coh_i"] = inten.coh / yearly / 1e6
    inten["ratio"] = inten.rrf_i / inten.coh_i
    coh_dom = sorted(inten[(inten.coh_i >= 0.9) & (inten.ratio < 0.8)].index)
    rrf_heavy = sorted(inten[(inten.coh_i >= 0.9) & (inten.ratio >= 0.8)].index)

    def agg(qs, codes=None, src=d):
        s = src[src.q.isin(pd.to_datetime(qs))]
        if codes is not None:
            s = s[s.cc.isin(codes)]
        return s.groupby("cc")[["eu", "ne"]].sum()

    Q = lambda y, ms: [f"{y}-{m:02d}-01" for m in ms]
    q13 = [1, 4, 7]
    cur, prev = sorted(part.q.unique())[-1], sorted(part.q.unique())[0]
    asof_file = os.path.join(CACHE, "api_eu_asof.txt")
    asof = open(asof_file).read().strip() if os.path.exists(asof_file) else (pd.Timestamp(today) - pd.Timedelta(days=1)).strftime("%Y-%m-%d")
    pdays = f"{pd.Timestamp(cur):%-d %b}–{pd.Timestamp(asof):%-d %b}"
    effects = {
        "_definition": ("Ratio = (EU-funded calls after / before) ÷ (other calls after / before), pooled over countries "
                        f"with >= {MIN_EU} EU-funded calls in both periods; lo/hi = 95% bootstrap interval over countries "
                        f"({B} resamples). Dividing by other calls removes TED's overall growth and seasonality is matched "
                        "by comparing the same quarters. Each comparison stays within one notice format."),
        "ramp_2025_vs_2024": {"label": "2025 vs 2024, all EU countries (eForms flag)",
                              **did(agg(Q(2024, [1, 4, 7, 10])), agg(Q(2025, [1, 4, 7, 10])), rng)},
        "ramp_cohesion_countries": {"label": "2025 vs 2024, cohesion-dominated countries", "codes": coh_dom,
                                    **did(agg(Q(2024, [1, 4, 7, 10]), coh_dom), agg(Q(2025, [1, 4, 7, 10]), coh_dom), rng)},
        "cliff_octnov_2026_vs_2025": {"label": f"{pdays} {pd.Timestamp(cur).year} vs the same days {pd.Timestamp(prev).year}, all EU countries",
                                      **did(part[part.q == prev].set_index("cc")[["eu", "ne"]],
                                            part[part.q == cur].set_index("cc")[["eu", "ne"]], rng)},
        "cliff_q23_2026_vs_2025": {"label": "Q2–Q3 2026 vs Q2–Q3 2025, all EU countries",
                                   **did(agg(Q(2025, [4, 7])), agg(Q(2026, [4, 7])), rng)},
        "cliff_rrf_heavy": {"label": "Q2–Q3 2026 vs Q2–Q3 2025, recovery-fund-heavy countries", "codes": rrf_heavy,
                            **did(agg(Q(2025, [4, 7]), rrf_heavy), agg(Q(2026, [4, 7]), rrf_heavy), rng)},
        "closure_2014_20": {"label": "Q1–Q3 2023 vs Q1–Q3 2021–22, cohesion-dominated countries (2014-20 programmes ending; legacy flag)",
                            "codes": coh_dom,
                            **did(agg(Q(2021, q13) + Q(2022, q13), coh_dom) / 2, agg(Q(2023, q13), coh_dom), rng)},
        "groups": {"_definition": ("Countries with 2021-27 cohesion money >= €0.9M per yearly TED call, split by "
                                   "recovery-fund allocation / cohesion allocation < 0.8 (cohesion-dominated) or >= 0.8 "
                                   "(recovery-fund-heavy). Allocations: RRF scoreboard and cohesion open data."),
                   "cohesion_dominated": coh_dom, "rrf_heavy": rrf_heavy},
    }

    def rows(s, partial=False):
        out = []
        for _, r in s.sort_values("q").iterrows():
            o = {"q": qlabel(r.q), "eu": int(r.eu), "all": int(r.n), "share": round(r.eu / r.n, 4) if r.n else None,
                 "src": r.src if "src" in r else "eforms"}
            if partial:
                o["partial"] = True
            out.append(o)
        return out

    countries = {}
    for cc in EU27:
        s = d[d.cc == cc].copy()
        p = part[(part.cc == cc) & (part.q == cur)].assign(src="eforms")
        countries[cc] = rows(s) + rows(p, partial=True)
    tot = d.groupby(["q", "src"])[["eu", "n"]].sum().reset_index()
    ptot = part[part.q == cur].groupby("q")[["eu", "n"]].sum().reset_index().assign(src="eforms")
    pprev = part[part.q == prev][["eu", "n"]].sum()
    out = {
        "_definition": ("Calls for tenders on TED (contract notices) per quarter and EU member state, and how many say the "
                        "contract is financed by EU funds. 2019-01..2023-09: TED CSV bulk files, field B_EU_FUNDS (one count "
                        "per notice). 2024-01 onward: TED search API, eForms notices with eu-fund-lot=eu-funds. The last "
                        "quarter is partial (flag 'partial'). Share = eu / all. Neither flag names the programme, so cohesion "
                        "and recovery-fund money are counted together."),
        "source": {"name": "TED (Publications Office of the EU): CSV bulk files on data.europa.eu + TED search API",
                   "url": "https://data.europa.eu/data/datasets/ted-csv", "api": API},
        "as_of": asof,
        "partial_quarter": {"q": qlabel(cur), "days": pdays,
                            "same_days_prior_year": {"q": qlabel(prev), "eu": int(pprev.eu), "all": int(pprev.n),
                                                     "share": round(pprev.eu / pprev.n, 4)}},
        "countries": countries,
        "eu_total": rows(tot) + rows(ptot, partial=True),
        "events": [
            {"date": "2021-01-01", "label": "2021-27 programmes start (eligibility)"},
            {"date": "2023-10-25", "label": "eForms mandatory: EU-funds flag changes definition"},
            {"date": "2023-12-31", "label": "2014-20 eligibility ends"},
            {"date": "2026-08-31", "label": "Recovery fund: milestones and targets due"},
            {"date": "2026-12-31", "label": "Recovery fund: last payments"},
        ],
        "effects": effects,
        "quirks": [
            "2023-Q4 is left out: legacy and eForms notices mix and the eForms flag misses the legacy ones.",
            "The flag changes definition at the eForms switch (B_EU_FUNDS -> eu-fund-lot), so levels before and after "
            "2023-Q4 are not strictly comparable; every measured effect compares periods within one format.",
            "2018 is left out: the legacy flag is almost never set in 2018-H2.",
            "Non-EU senders (UK, NO, CH, IS, LI, MK) are left out; the UK flags ~99% of notices as EU-funded from 2021.",
            "Counts are notices (calls), not lots or money.",
        ],
    }
    return out


# ---------------------------------------------------------------- profile
def profile():
    a = duckdb.sql(f"""SELECT CASE WHEN cc = 'GR' THEN 'EL' ELSE cc END cc, yr, dv, toc, top, eu, offers,
            (nonaward IS NOT NULL AND length(nonaward) > 0)::INT fail
        FROM '{CACHE}/can.parquet' WHERE yr >= 2019 AND dv IS NOT NULL AND toc IN ('W', 'S', 'U')""").df()
    a = a[a.cc.isin(EU27)]
    a["single"] = np.where(a.offers.notna(), (a.offers == 1).astype(float), np.nan)
    rng = np.random.default_rng(0)

    def within(df, y, keys=("cc", "yr", "dv", "toc", "top")):
        s = df[df[y].notna()]
        g = s.groupby(list(keys) + ["eu"])[y].agg(["mean", "size"]).unstack("eu").dropna()
        g = g[(g[("size", 0)] >= 5) & (g[("size", 1)] >= 5)]
        diff = (g[("mean", 1)] - g[("mean", 0)]).to_numpy()
        w = g[("size", 1)].to_numpy()
        est = np.average(diff, weights=w)
        bs = []
        for _ in range(500):
            i = rng.integers(0, len(diff), len(diff))
            bs.append(np.average(diff[i], weights=w[i]))
        lo, hi = np.percentile(bs, [2.5, 97.5])
        base = np.average(g[("mean", 0)].to_numpy(), weights=w)
        return {"pp": round(est * 100, 1), "lo": round(lo * 100, 1), "hi": round(hi * 100, 1),
                "base": round(float(base), 3), "eu_lots": int(w.sum()), "cells": int(len(diff))}

    effects = {"_definition": ("EU-funded minus other lots, in percentage points, compared within cells of country x year x "
                               "CPV division x contract type x procedure type and weighted by EU-funded lots; base = the "
                               "other lots' rate in the same cells; lo/hi = 95% bootstrap interval over cells. "
                               "single_bid = share of lots with exactly one offer (offers known); fail = award notice says "
                               "the procedure was unsuccessful or discontinued.")}
    for name, sub in [("all", a), ("works", a[a.toc == "W"]), ("supplies", a[a.toc == "U"]), ("services", a[a.toc == "S"])]:
        effects[name] = {"single_bid": within(sub, "single"), "fail": within(sub, "fail")}

    g = a.groupby(["cc", "dv", "toc", "eu"]).agg(n=("fail", "size"), fail=("fail", "mean"),
                                                 n_off=("single", "count"), single=("single", "mean")).unstack("eu")
    g = g[(g[("n", 1)] >= CELL_MIN) & (g[("n", 0)] >= CELL_MIN)].fillna(np.nan)
    r3 = lambda v: None if pd.isna(v) else round(float(v), 3)
    cells = [[cc, dv, toc, int(r[("n", 1)]), int(r[("n", 0)]),
              r3(r[("single", 1)]) if r[("n_off", 1)] >= CELL_MIN else None,
              r3(r[("single", 0)]) if r[("n_off", 0)] >= CELL_MIN else None,
              r3(r[("fail", 1)]), r3(r[("fail", 0)])]
             for (cc, dv, toc), r in g.iterrows()]
    return {
        "_definition": ("How EU-funded tenders differ from other tenders, from TED contract award notices 2019-2023 "
                        "(TED CSV bulk file, one row per awarded or non-awarded lot; B_EU_FUNDS, NUMBER_OFFERS, "
                        "INFO_ON_NON_AWARD). Cells: country x CPV division (2 digits) x contract type (W works, U "
                        f"supplies, S services) with >= {CELL_MIN} EU-funded and >= {CELL_MIN} other lots."),
        "source": {"name": "TED (Publications Office of the EU): contract award notices 2018-2023, CSV bulk file",
                   "url": "https://data.europa.eu/data/datasets/ted-csv"},
        "period": "2019-2023",
        "as_of": "2023-12-31",
        "effects": effects,
        "cell_columns": ["cc", "dv", "toc", "eu_lots", "other_lots", "single_bid_eu", "single_bid_other", "fail_eu", "fail_other"],
        "cells": cells,
        "caveats": ["Associations within comparable cells, not causal effects.",
                    "Notice cancellation itself cannot be measured: the CSV flag is set on ~0.03% of notices.",
                    "Number of offers is missing on part of the lots; single-bid rates use lots where it is known."],
    }


def write(name, obj):
    path = os.path.join(REAL, name)
    with open(path, "w") as f:
        json.dump(obj, f, ensure_ascii=False, separators=(",", ":"))
        f.write("\n")
    print(f"wrote {path}: {os.path.getsize(path) / 1024:.0f} KB")


def main():
    today = dt.date.today()
    if "--refresh" in sys.argv:
        refresh(today)
    c = cycle(today)
    write("eu_cycle.json", c)
    for k, v in c["effects"].items():
        if isinstance(v, dict) and "ratio" in v:
            print(f"  {k}: x{v['ratio']} ({v['lo']}-{v['hi']}), n={v['n']}")
    p = profile()
    write("eu_profile.json", p)
    for k in ("all", "works", "supplies", "services"):
        e = p["effects"][k]
        print(f"  {k}: single-bid {e['single_bid']['pp']:+} pp ({e['single_bid']['lo']}..{e['single_bid']['hi']}), "
              f"fail {e['fail']['pp']:+} pp ({e['fail']['lo']}..{e['fail']['hi']})")


if __name__ == "__main__":
    main()
