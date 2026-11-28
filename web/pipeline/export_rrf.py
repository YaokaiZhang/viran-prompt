"""Turn the cached Recovery and Resilience Scoreboard table into the compact JSON the /cliff page reads.

Input:  $CACHE_DIR/rrf.json  (written by fetch_rrf.py; never in the repo)
        web/src/data/real/cliff.json  (TED calls per month and country, written by build.py)
Output: web/src/data/real/rrf.json

Public statistics only (per-member-state aggregates). Country codes follow cliff.json / TED:
EU codes, so Greece is EL (the cache keys Greece as GR and keeps EL in eu_code).

    python web/pipeline/export_rrf.py
"""
import json
import os
import statistics

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE_DIR = os.environ.get(
    "CACHE_DIR",
    "/tmp/claude-0/-home-user-viran-prompt/cb198116-8bec-5130-afbb-4f1607772e2c/scratchpad/rrf_cache",
)
REAL = os.path.join(HERE, "..", "src", "data", "real")
SOURCE_NAME = "European Commission, Recovery and Resilience Scoreboard"
MIN_CALLS = 50  # countries with fewer TED calls are left out of the correlation


def share(a, b):
    return round(a / b, 4) if b else None


def main():
    with open(os.path.join(CACHE_DIR, "rrf.json")) as f:
        raw = json.load(f)
    with open(os.path.join(REAL, "cliff.json")) as f:
        cliff = json.load(f)
    ted = {c["country"]: c for c in cliff["countries"]}
    months = cliff["months"]

    countries = []
    for v in raw["countries"].values():
        code = v["eu_code"]
        t = ted.get(code)
        countries.append({
            "code": code,
            "name": v["name"],
            "allocation_eur": v["allocation_eur"],
            "disbursed_eur": v["disbursed_eur"],
            "disbursed_share": v["disbursed_share"],
            "milestones_fulfilled": v["milestones_fulfilled"],
            "milestones_total": v["milestones_total"],
            "fulfilled_share": v["fulfilled_share"],
            "pending_requests": v["payment_requests_pending"],
            "pending_requested_eur": v["pending_requested_eur"],
            "last_payment_date": v["last_payment_date"],
            "ted_calls": t["calls_total"] if t else None,
            "ted_eu_funded": t["eu_funded_total"] if t else None,
            "ted_eu_share": share(t["eu_funded_total"], t["calls_total"]) if t else None,
        })
    countries.sort(key=lambda c: (c["disbursed_share"], c["fulfilled_share"], c["code"]))

    alloc = sum(c["allocation_eur"] for c in countries)
    paid = sum(c["disbursed_eur"] for c in countries)
    m_done = sum(c["milestones_fulfilled"] for c in countries)
    m_all = sum(c["milestones_total"] for c in countries)
    eu_share = paid / alloc

    # Does being behind go with a higher EU-funded share of TED calls? (Pearson r across countries)
    pts = [(c["disbursed_share"], c["ted_eu_share"]) for c in countries if (c["ted_calls"] or 0) >= MIN_CALLS]
    r = statistics.correlation([p[0] for p in pts], [p[1] for p in pts]) if len(pts) >= 3 else None

    # Monthly TED calls of countries behind the EU-wide paid share vs the rest.
    behind = {c["code"] for c in countries if c["disbursed_share"] < eu_share}

    def group(codes):
        out = []
        for i, m in enumerate(months):
            calls = sum(ted[k]["monthly"][i]["calls"] for k in codes if k in ted)
            eu = sum(ted[k]["monthly"][i]["eu_funded"] for k in codes if k in ted)
            out.append({"month": m, "calls": calls, "eu_funded": eu, "eu_share": share(eu, calls)})
        return out

    rest = {c["code"] for c in countries} - behind
    out = {
        "_definition": ("Recovery and Resilience Facility progress per EU member state, from the Commission's scoreboard: "
                        "allocation = grants + loans; disbursed = net payments incl. pre-financing; milestones = milestones "
                        "and targets assessed fulfilled; ted_* = this dataset's TED calls since Dec 2025 (from cliff.json)."),
        "as_of": raw["as_of"],
        "source": {"name": SOURCE_NAME, "url": raw["source_url"]},
        "eu": {
            "allocation_eur": alloc,
            "disbursed_eur": paid,
            "disbursed_share": round(eu_share, 4),
            "unpaid_eur": alloc - paid,
            "milestones_fulfilled": m_done,
            "milestones_total": m_all,
            "fulfilled_share": share(m_done, m_all),
        },
        "ted_link": {
            "_definition": (f"Pearson r between share paid and EU-funded share of TED calls, countries with >= {MIN_CALLS} "
                            "calls; 'behind' = paid share below the EU-wide share."),
            "min_calls": MIN_CALLS,
            "countries": len(pts),
            "r": round(r, 3) if r is not None else None,
            "behind_codes": sorted(behind),
            "behind_monthly": group(behind),
            "rest_monthly": group(rest),
        },
        "countries": countries,
    }
    path = os.path.join(REAL, "rrf.json")
    with open(path, "w") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
        f.write("\n")
    print(f"wrote {path}: {len(countries)} countries, EU {paid / 1e9:.1f}bn of {alloc / 1e9:.1f}bn paid "
          f"({eu_share:.1%}), r={out['ted_link']['r']} over {len(pts)} countries")


if __name__ == "__main__":
    main()
