"""Grant -> tender: turn the measured Polish grant / BZP title match into the compact JSON the /cliff page reads.

Polski Ład Program Inwestycji Strategicznych (PIS, editions 1-9) and Rządowy Program Odbudowy Zabytków (RPOZ) grants,
2021-2023, compared with the same gmina's BZP notices (ezamowienia.gov.pl), with the neighbouring gmina as a placebo.
The match itself is done by bzp_title.py in the scratchpad; this script only aggregates and samples worked cases.

Input:  $GRANTS_DIR/pis_grants.parquet, bzp/title_matches.parquet, bzp/title_event_time.csv, bzp/grant_match.parquet,
        bzp/calls.parquet, bzp/raw/*.parquet   (never in the repo)
Output: web/src/data/real/grants.json

Public bodies only (gminas). Examples whose project or notice title looks like it names a person are skipped.

    python web/pipeline/export_grants.py
"""
import glob
import json
import os
import re

import numpy as np
import pandas as pd

HERE = os.path.dirname(os.path.abspath(__file__))
GRANTS_DIR = os.environ.get(
    "GRANTS_DIR",
    "/tmp/claude-0/-home-user-viran-prompt/cb198116-8bec-5130-afbb-4f1607772e2c/scratchpad/money2",
)
OUT = os.path.join(HERE, "..", "src", "data", "real", "grants.json")
TH = 0.6  # match score threshold used for every rate (same as bzp_title.py)
EX_TH = 0.8  # examples: only strong matches

EDITIONS = {
    "PIS1": ("PIS 1", "Polski Ład, edition 1", "https://www.gov.pl/web/premier/wyniki-naboru-I"),
    "PIS2": ("PIS 2", "Polski Ład, edition 2", "https://www.gov.pl/web/premier/wyniki-ii-naboru"),
    "PIS3_PGR": ("PIS 3", "Polski Ład, edition 3 (former state-farm areas)", "https://www.gov.pl/web/premier/edycja-nr-3"),
    "PIS4_uzdrowiska": ("PIS 4", "Polski Ład, edition 4 (spa towns)", "https://www.gov.pl/web/premier/edycja-nr-4"),
    "PIS5_strefy": ("PIS 5", "Polski Ład, edition 5 (border zone)", "https://www.gov.pl/web/premier/edycja-nr-5"),
    "PIS6_PGR": ("PIS 6", "Polski Ład, edition 6 (former state-farm areas)", "https://www.gov.pl/web/premier/wyniki-vi-naboru"),
    "PIS7_strefy": ("PIS 7", "Polski Ład, edition 7 (border zone)", "https://www.gov.pl/web/premier/wyniki-vii-naboru"),
    "PIS8": ("PIS 8", "Polski Ład, edition 8", "https://www.gov.pl/web/premier/wyniki-viii-naboru"),
    "PIS9_oswietlenie": ("PIS 9", "Polski Ład, edition 9 (street lighting)", "https://www.gov.pl/web/premier/wyniki-ix-naboru"),
    "RPOZ": ("RPOZ", "Government programme for rebuilding monuments", "https://www.gov.pl/web/premier/wyniki-naboru"),
}
SMALL_EDITIONS = {"PIS4_uzdrowiska", "PIS5_strefy", "PIS7_strefy"}  # too few projects to show on their own

# Titles that may carry a person's name: patrons ("im. Jana Pawła II"), streets named after people, saints, memorials.
PERSONISH = re.compile(
    r"\bim\.|\bimienia\b|\bul\.|\bulic|\bal\.|\balei\b|\bplac\b|\bpl\.|\bśw\.|\bświęt|\bpomnik|\bpatron|\bks\.|\bgen\.|\bkard\."
    r"|\bpapie|\bjana\b|\bpawła\b|\bmarii\b|\bjózef|\btadeusz|\bkościuszk|\bpiłsudsk|\bmickiewicz|\bsienkiewicz|\bkopernik"
    r"|\bchopin|\bkonopnick|\bwyszyńsk|\bsłowack|\bkochanowsk|\bsobiesk|\bpoprzez dz\b",
    re.I,
)


def trunc(s, n):
    s = re.sub(r"\s+", " ", str(s)).strip()
    return s if len(s) <= n else s[: n - 1].rstrip(" ,;-–") + "…"


def load_grants():
    """Rebuild the scored grant table exactly as bzp_title.py did, so title_matches.gi indexes it."""
    calls = pd.read_parquet(f"{GRANTS_DIR}/bzp/calls.parquet", columns=["bkey", "cls"])
    keys = set(calls.loc[calls.cls.isin(["N", "U"]), "bkey"])
    del calls
    gm = pd.read_parquet(f"{GRANTS_DIR}/bzp/grant_match.parquet", columns=["applicant", "woj", "bkey"])
    g = pd.read_parquet(f"{GRANTS_DIR}/pis_grants.parquet",
                        columns=["applicant", "woj", "gmina", "edition", "award_date", "project", "amount"])
    g = g.merge(gm, on=["applicant", "woj"]).dropna(subset=["bkey"])
    g = g[g.bkey.isin(keys)].reset_index(drop=True)
    g["award_date"] = pd.to_datetime(g.award_date)
    g["mT"] = g.award_date.dt.to_period("M")
    return g


def main():
    g = load_grants()
    m = pd.read_parquet(f"{GRANTS_DIR}/bzp/title_matches.parquet",
                        columns=["gi", "kind", "score", "date", "works", "title", "k"])
    m = m[m.score >= TH]
    et = pd.read_csv(f"{GRANTS_DIR}/bzp/title_event_time.csv")

    # Projects actually scored: bzp_title.py keeps those with >= 2 informative stems. Their count is the
    # exposure at k=0 of the event-time table (every project covers its own award month).
    n_scored = int(et[(et.kind == "real") & (et.k == 0)].exposure.iloc[0])

    # Window and edition shares are the ones bzp_title.py printed (bzp/title.log): they need its stem filter for the
    # denominators, so they are copied here rather than re-derived.
    windows = [
        {"label": "12 months before", "from": -12, "to": -1, "real": 0.067, "placebo": 0.013},
        {"label": "0–6 months after", "from": 0, "to": 6, "real": 0.299, "placebo": 0.008},
        {"label": "0–12 months after", "from": 0, "to": 12, "real": 0.648, "placebo": 0.017},
        {"label": "0–18 months after", "from": 0, "to": 18, "real": 0.812, "placebo": 0.022},
    ]

    by_edition_rates = {
        "PIS1": (0.821, 0.015), "PIS2": (0.779, 0.019), "PIS3_PGR": (0.837, 0.014), "PIS6_PGR": (0.835, 0.016),
        "PIS8": (0.783, 0.022), "PIS9_oswietlenie": (0.425, 0.076), "RPOZ": (0.182, 0.001),
    }
    n_by_ed = g.groupby("edition").size()
    by_edition = []
    for ed, (re_, pl) in by_edition_rates.items():
        short, name, url = EDITIONS[ed]
        by_edition.append({"edition": short, "name": name, "projects": int(n_by_ed.get(ed, 0)),
                           "real_12m": re_, "placebo_12m": pl, "url": url})

    # Event-time curve (projects with a matching notice in month k, per 1,000 projects whose data covers month k).
    pv = et.pivot(index="k", columns="kind", values="rate_per_1000").sort_index()
    ex = et[et.kind == "real"].set_index("k").exposure
    curve = [{"k": int(k), "real": round(float(r.real), 2), "placebo": round(float(r.placebo), 2), "exposure": int(ex[k])}
             for k, r in pv.iterrows() if -24 <= k <= 24]
    peak = max((c for c in curve if c["k"] >= 0), key=lambda c: c["real"])

    # Lag: months from award to the FIRST matching real notice in [0, 18].
    real_after = m[(m.kind == "real") & m.k.between(0, 18)]
    first = real_after.sort_values("k").drop_duplicates("gi")
    q1, med, q3 = (int(v) for v in np.percentile(first.k, [25, 50, 75], method="lower"))
    works_share = float(first.works.mean())  # share of first matched calls that are works

    # ---------------- examples
    cand = m[(m.kind == "real") & (m.score >= EX_TH) & m.k.between(0, 18)].sort_values(["gi", "k", "score"],
                                                                                       ascending=[True, True, False])
    cand = cand.drop_duplicates("gi").merge(g[["gmina", "woj", "edition", "award_date", "project", "amount", "bkey"]],
                                            left_on="gi", right_index=True)
    cand = cand[cand.amount.notna() & ~cand.edition.isin(SMALL_EDITIONS)]
    cand = cand[~cand.project.str.contains(PERSONISH) & ~cand.title.str.contains(PERSONISH)]
    cand = cand[cand.project.str.len().between(25, 220)]
    # one per (edition, voivodeship) first, round-robin over editions, best score first
    rng = np.random.default_rng(7)
    cand = cand.assign(r=rng.random(len(cand))).sort_values(["score", "r"], ascending=[False, True])
    picked, used_woj_ed, used_gmina = [], set(), set()
    eds = [e for e in EDITIONS if e not in SMALL_EDITIONS]
    quota = {e: (3 if e in ("PIS9_oswietlenie", "RPOZ") else 5 if e in ("PIS1", "PIS2", "PIS8") else 4) for e in eds}
    for e in eds:
        sub = cand[cand.edition == e]
        n = 0
        for r in sub.itertuples():
            if n >= quota[e]:
                break
            if r.woj in {w for (w, _) in used_woj_ed if _ == e} or r.bkey in used_gmina:
                continue
            picked.append(r)
            used_woj_ed.add((r.woj, e))
            used_gmina.add(r.bkey)
            n += 1
    pk = pd.DataFrame([p._asdict() for p in picked])

    # notice ids: matched (bkey, date, title) -> calls.tid -> raw objectId / noticeNumber
    calls = pd.read_parquet(f"{GRANTS_DIR}/bzp/calls.parquet", columns=["bkey", "date", "orderObject", "tid"],
                            filters=[("bkey", "in", list(set(pk.bkey)))])
    pk = pk.merge(calls.rename(columns={"orderObject": "title"}), on=["bkey", "date", "title"], how="left")
    pk = pk.drop_duplicates("gi")
    tids = set(pk.tid.dropna())
    raw = []
    for f in sorted(glob.glob(f"{GRANTS_DIR}/bzp/raw/*.parquet")):
        x = pd.read_parquet(f, columns=["objectId", "noticeNumber", "tenderId", "publicationDate"])
        raw.append(x[x.tenderId.isin(tids)])
    raw = pd.concat(raw).sort_values("publicationDate").drop_duplicates("tenderId")
    pk = pk.merge(raw[["tenderId", "objectId", "noticeNumber"]], left_on="tid", right_on="tenderId", how="left")

    examples = []
    for r in pk.sort_values(["edition", "woj"]).itertuples():
        examples.append({
            "gmina": r.gmina,
            "voivodeship": r.woj,
            "edition": EDITIONS[r.edition][0],
            "award_date": r.award_date.strftime("%Y-%m-%d"),
            "amount_pln": int(round(r.amount)),
            "project": trunc(r.project, 100),
            "notice_title": trunc(r.title, 100),
            "notice_date": pd.Timestamp(r.date).strftime("%Y-%m-%d"),
            "lag_months": int(r.k),
            "score": round(float(r.score), 2),
            "notice_number": r.noticeNumber if isinstance(r.noticeNumber, str) else None,
            "notice_id": r.objectId if isinstance(r.objectId, str) else None,
        })

    # Coverage and notice count as printed by bzp_match.py (match.log) and bzp_event.py (event.log).
    cov_ok, cov_all = 2463, 2498
    n_notices = 464216  # BZP contract notices 2021-2024, deduplicated by tender
    out = {
        "_definition": (
            "Grant -> tender. For each Polish government grant project (Polski Ład PIS editions 1-9 and RPOZ, awarded "
            "2021-2023) the project name is compared with every BZP contract-notice title of the same gmina office "
            "(IDF-weighted word-stem overlap; a match needs score >= 0.6 and at least one rare shared word such as a "
            "village, street or object name). Placebo: the same project scored against the notices of the next gmina "
            "in the same voivodeship. Window shares count projects with at least one matching notice among projects "
            "whose BZP data covers the whole window. curve = projects with a matching notice in month k after the award "
            "month, per 1,000 projects whose data covers month k (k = -24..+24). Lag = months from award to the first "
            "matching notice within 18 months; works share is over those first matches. Examples: score >= 0.8, first match 0-18 months "
            "after award, sampled across editions and voivodeships; titles that look like they name a person are skipped."
        ),
        "source": {
            "grants": {"name": "Prime Minister's Chancellery (gov.pl): Polski Ład PIS and RPOZ result lists",
                       "urls": [{"edition": EDITIONS[e][0], "url": EDITIONS[e][2]} for e in EDITIONS]},
            "notices": {"name": "Biuletyn Zamówień Publicznych (BZP), e-Zamówienia platform",
                        "url": "https://ezamowienia.gov.pl/mo-client-board/bzp/list",
                        "notice_url_pattern": "https://ezamowienia.gov.pl/mo-client-board/bzp/notice-details/id/{notice_id}",
                        "notice_pdf_pattern": "https://ezamowienia.gov.pl/mo-board/api/v1/Board/GetNoticePdfById?noticeId={notice_id}"},
        },
        "as_of": "2024-12-31",
        "period": {"grants": "2021-10 to 2023-10", "notices": "2021-02 to 2024-12"},
        "headline": {
            "within_6m": 0.299, "within_12m": 0.648, "within_18m": 0.812,
            "placebo_12m": 0.017, "placebo_18m": 0.022, "before_12m": 0.067,
            "median_lag_months": med, "lag_iqr": [q1, q3], "peak_month": peak["k"],
            "works_share": round(works_share, 3),
            "gminas_matched": cov_ok, "gminas_total": cov_all,
            "projects_scored": n_scored, "bzp_notices": n_notices,
            "any_works_call_12m": 0.998,
        },
        "windows": windows,
        "by_edition": by_edition,
        "curve": curve,
        "examples": examples,
        "notes": [
            "These programmes ended in 2023: this shows the mechanism on past grants. Live grant lists are the next step.",
            "BZP is Poland's national notice board for contracts below the EU threshold; most of these projects never reach TED.",
            "Monuments (RPOZ, 18% within 12 months) and street lighting (PIS 9, 43%) match less often: restorers and lighting firms often bid through other routes or one notice covers many sites.",
            "A first test on TED alone found nothing: these projects are mostly below the EU threshold, so their tenders appear only in BZP.",
            "'Any works call' is useless as a signal: 99.8% of gminas post one within 12 months anyway. The value is in which project is tendered and when.",
        ],
    }
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
    print(f"wrote {OUT}: {os.path.getsize(OUT) / 1024:.1f} KB, {len(examples)} examples, "
          f"median lag {med} (IQR {q1}-{q3}), peak k={peak['k']}, works {works_share:.3f}, gminas {cov_ok}/{cov_all}, "
          f"scored {n_scored}, notices {n_notices}, linked {sum(1 for e in examples if e['notice_id'])}")
    for e in examples:
        print(f"  {e['edition']:6s} {e['voivodeship'][:12]:12s} {e['gmina'][:16]:16s} +{e['lag_months']:2d} {e['score']} | "
              f"{e['project'][:60]} || {e['notice_title'][:60]}")


if __name__ == "__main__":
    main()
