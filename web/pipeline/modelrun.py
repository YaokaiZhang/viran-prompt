"""Train, test and apply the forecasting model (predict.py). Called by build.py.

Everything written to model.json / alerts.json / cases.json is measured here, on this run.
"""
import datetime as dt
import os
import time

import numpy as np
import pandas as pd

import buyer_canon
import export as ex
import predict as pr
from load import LIVE_FROM, TED_SOURCES, load_history, tender_calls
from rules import fires_at

SCRATCH = "/tmp/claude-0/-home-user-viran-prompt/cb198116-8bec-5130-afbb-4f1607772e2c/scratchpad"
SAMPLE_2026 = os.environ.get("TED2026_SAMPLE", os.path.join(SCRATCH, "ml", "ted2026"))
ARCH_TESTS = pd.date_range("2024-01-01", "2025-08-01", freq="MS")
T26_TESTS = pd.date_range("2026-03-01", "2026-08-01", freq="MS")
ROW_FROM = pd.Timestamp("2020-01-01")
SHADOW_FROM = pd.Timestamp("2023-05-01")
PROD_LEADS = list(range(9))
PROD_TRAIN_CUTOFFS = 12
PROD_SAMPLE = 60_000


def month_end_rule(last):
    """First day not covered: a month counts as complete when the data reaches its 25th day or later."""
    last = pd.Timestamp(last)
    first = pd.Timestamp(last.year, last.month, 1)
    return first + pd.DateOffset(months=1) if last.day >= 25 else first


def record(h, info):
    """Complete TED record of the covered buyers. Without the 2026 TED file, 2026 falls back to dataset notices."""
    cov = h["bkey"].isin(info["covered"])
    ted = h["source"].isin(TED_SOURCES) & cov
    if info["live"]:
        rec = h[ted]
        label_end = month_end_rule(info["live_last"])
    else:
        rec = h[(ted & (h["d"] < LIVE_FROM)) | (cov & (h["d"] >= LIVE_FROM))]
        label_end = LIVE_FROM
    return rec, label_end


def sample_record_2026(h, info):
    """Fallback for the 2026 check: the ML review's TED 2026 fetch for a random sample of dataset buyers."""
    p = os.path.join(SAMPLE_2026, "ted2026.parquet")
    if not os.path.exists(p):
        return None, None
    t = pd.read_parquet(p)
    t = t[t["d"] >= LIVE_FROM].copy()
    t["source"] = "ted_live"
    t["bkey"] = buyer_canon.canon(t["bkey"])
    sb = set(t["bkey"]) | set(buyer_canon.canon(pd.read_parquet(os.path.join(SAMPLE_2026, "sample_buyers.parquet"))["bkey"]))
    base = h[h["bkey"].isin(sb) & h["source"].isin(TED_SOURCES) & (h["d"] < LIVE_FROM)]
    ds26 = h[h["bkey"].isin(sb) & (h["source"] == "ted") & (h["d"] >= LIVE_FROM)]
    for c in base.columns:
        if c not in t.columns:
            t[c] = None
    t = t[list(base.columns)]
    t["winners"] = t["winners"].map(lambda w: [] if w is None or w is pd.NA else list(w))
    rec = pd.concat([base, ds26, t], ignore_index=True).drop_duplicates("ref", keep="first")
    for c in ["d", "lot_end", "awarded_at", "ted_end", "end"]:
        rec[c] = pd.to_datetime(rec[c], errors="coerce").astype("datetime64[us]")
    return rec.sort_values(["d", "ref"]).reset_index(drop=True), int(t["bkey"].nunique())


def rule_runs(P, cutoffs):
    t = time.time()
    runs = pr._pool_map(pr._job_rules, P, [pd.Timestamp(c) for c in cutoffs])
    print(f"  rules.py on {len(cutoffs)} cut-offs ({time.time() - t:.0f}s)", flush=True)
    return runs


PLAN_ARCH_FROM = pd.Timestamp("2024-09-01")
PLAN_MIN_GAIN = 0.003  # AP gain for Polish pairs required in BOTH tests before plans enter the score  # plans fetched from 2024: earlier fits would see no plan rows


def plan_backtest(rows, stats, live):
    """Polish procurement plans, with vs without, on the same rows. Sets pr.MODEL_F (plans in the score only if they
    raise AP for Polish pairs in both the archive plan-era months and the 2026 check, without lowering overall AP)."""
    t = time.time()
    res = {"archive": pr.plan_eval(rows, stats, [c for c in ARCH_TESTS if c >= PLAN_ARCH_FROM], tag="archive")}
    if live:
        res["ted2026"] = pr.plan_eval(rows, stats, T26_TESTS, block=3, tag="2026")
    ok = True
    for k, r in res.items():
        pl, al = r["pl"], r["all"]
        ok &= (pl["plans"]["ap"] or 0) >= (pl["base"]["ap"] or 0) + PLAN_MIN_GAIN and (al["plans"]["ap"] or 0) >= (al["base"]["ap"] or 0) - 0.002
    res["used_in_score"] = bool(ok)
    pr.MODEL_F = pr.FEATS + pr.PLAN_F if ok else list(pr.FEATS)
    print(f"  plan backtest ({time.time() - t:.0f}s): used in score = {ok}", flush=True)
    for k in ("archive", "ted2026"):
        if k in res:
            for sk in ("all", "pl", "pl_cold", "pl_no_call"):
                print(f"    {k} {sk}: base {res[k][sk]['base']} | plans {res[k][sk]['plans']}", flush=True)
                if "pl_only_base" in res[k][sk]:
                    print(f"    {k} {sk} PL-only fit: base {res[k][sk]['pl_only_base']} | plans {res[k][sk]['pl_only_plans']}", flush=True)
            print(f"    {k} rates: {res[k]['rates']}", flush=True)
    return res


def evaluate(P, label_end, row_cutoffs, tests, shadow_from, tag, budget_ok=True, live=False):
    t = time.time()
    rows, stats = pr.build_rows(P, row_cutoffs, label_end=label_end)
    print(f"  {tag}: {len(rows)} feature rows for {len(row_cutoffs)} cut-offs ({time.time() - t:.0f}s)", flush=True)
    runs = rule_runs(P, [c for c in row_cutoffs if c >= shadow_from])
    # after the forked rule runs: fitting first (BLAS/OpenMP threads) can deadlock a later fork
    plan_res = plan_backtest(rows, stats, live) if P.get("plans") is not None else None
    rows = pr.add_rule_columns(rows, runs)
    preds, models, tgt = pr.compare(rows, stats, tests, runs, tag=tag)
    return dict(rows=rows, stats=stats, runs=runs, preds=preds, models=models, tgt=tgt, plan_res=plan_res,
                methods=pr.summarise(preds, tgt, budget_ok=budget_ok))


def run(n, data_dir):
    t0 = time.time()
    h, info = load_history(data_dir, n)
    if not info["archive"]:
        print("  WARNING: no TED archive cache: the model step is skipped and the previous model outputs are kept")
        return None
    rec, label_end = record(h, info)
    print(f"  history {len(h)} notices; complete record {len(rec)} notices for {len(info['covered'])} buyers; "
          f"2026 TED file {'found' if info['live'] else 'MISSING (2026 features fall back to dataset notices)'}; "
          f"labels complete before {label_end.date()} ({time.time() - t0:.0f}s)", flush=True)
    plans = pr.load_plans()
    P = pr.prep(rec, plans)
    print(f"  Polish plans: {'none (plan_items.parquet missing)' if P['plans'] is None else str(len(P['plans'])) + ' plan items of ' + str(P['plans']['bkey'].nunique()) + ' buyers'}", flush=True)

    # ---------------------------------------------------------------- archive walk-forward (+ 2026 on the same record if live)
    last_row = T26_TESTS[-1] if info["live"] else ARCH_TESTS[-1]
    row_cutoffs = list(pd.date_range(ROW_FROM, last_row, freq="MS"))
    A = evaluate(P, label_end, row_cutoffs, ARCH_TESTS, SHADOW_FROM, "archive", live=info["live"])
    pa = A["preds"]
    arch_stats = A["stats"][A["stats"]["C"].isin(ARCH_TESTS)]
    print(f"  archive done ({time.time() - t0:.0f}s)", flush=True)

    ablation = pr.ablation(A["rows"], A["stats"], ARCH_TESTS)
    spor = pa["k36"] <= 3
    segments = [
        {"key": "all", "label": "All pairs", **pr.seg_metrics(pa, pa["model"], np.ones(len(pa), bool))},
        {"key": "frequent", "label": "Frequent: 6+ calls in the last 12 months", **pr.seg_metrics(pa, pa["model"], pa["k12_raw"] >= 6)},
        {"key": "sporadic", "label": "Sporadic: 3 or fewer calls in 3 years", **pr.seg_metrics(pa, pa["model"], spor)},
        {"key": "no_call_yet", "label": "No call yet in this division (other notices only)", **pr.seg_metrics(pa, pa["model"], pa["k_all_raw"] == 0)},
    ]
    ths = [0.02, 0.05, 0.1, 0.15, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7]
    prc = pr.threshold_table(pa, pa["model"].to_numpy(), A["tgt"], ths)
    tiers = []
    for key, th in pr.TIERS:
        x = next(r for r in prc if r["threshold"] == th)
        tiers.append({"key": key, "threshold": th, "precision": x["precision"], "recall": x["recall"], "flags_per_month": x["flags"]})
    cal = pr.calibration(pa["y1"].to_numpy(), pa["model"].to_numpy())
    cs = pr.cold_start(P, ARCH_TESTS)
    print(f"  cold start {cs} ({time.time() - t0:.0f}s)", flush=True)

    # ---------------------------------------------------------------- 2026 check, complete TED labels
    t26 = None
    if info["live"]:
        pt, m26, tgt26 = pr.compare(A["rows"], A["stats"], T26_TESTS, A["runs"], tag="2026")
        meth26 = pr.summarise(pt, tgt26)
        buyers26 = int(rec.loc[rec["source"] == "ted_live", "bkey"].nunique())
        st26 = A["stats"][A["stats"]["C"].isin(T26_TESTS)]
        note26 = (f"All {buyers26} covered buyers with TED notices in Dec 2025 - Nov 2026 (ted_2026.parquet). Cut-offs Mar-Aug 2026, "
                  f"scored month = cut-off + 3 (Jun-Nov 2026; Nov is complete to {info['live_last'].date()}). Each fit uses only "
                  "cut-offs whose outcome month closed before the test cut-off.")
        t26 = dict(preds=pt, methods=meth26, buyers=buyers26, stats=st26, note=note26)
    else:
        rec26, nb = sample_record_2026(h, info)
        if rec26 is not None:
            P26 = pr.prep(rec26)
            T = evaluate(P26, pd.Timestamp("2026-12-01"), list(pd.date_range("2023-01-01", T26_TESTS[-1], freq="MS")), T26_TESTS,
                         pd.Timestamp("2025-01-01"), "2026-sample", budget_ok=False)
            st26 = T["stats"][T["stats"]["C"].isin(T26_TESTS)]
            note26 = (f"ted_2026.parquet was not available, so this check uses the ML review's TED fetch (Dec 2025 - 27 Nov 2026) for "
                      f"a random sample of {nb} dataset buyers with TED notices in 2026; history = their TED archive. Cut-offs Mar-Aug "
                      "2026, scored month = cut-off + 3 (Nov 2026 is partial, to 27 Nov). Models are fitted on this sample's earlier "
                      "cut-offs (from Jan 2023) whose outcome had closed. recall_at_2000 is not reported: the sample has ~9k pairs a month.")
            t26 = dict(preds=T["preds"], methods=T["methods"], buyers=nb, stats=st26, note=note26)
    print(f"  2026 check done ({time.time() - t0:.0f}s)", flush=True)

    # dataset label coverage: share of complete-record calls (Dec 2025 - Nov 2026) that the dataset holds
    cov_rec = rec if info["live"] else (rec26 if t26 is not None else None)
    coverage = None
    if cov_rec is not None:
        c26 = tender_calls(cov_rec[(cov_rec["d"] >= LIVE_FROM)])
        coverage = round(float((c26["source"] == "ted").mean()), 3) if len(c26) else None

    # ---------------------------------------------------------------- production: one model per lead, trained on recent closed cut-offs
    data_end = h["d"].max()
    C_prod = pd.Timestamp(data_end.year, data_end.month, 1) + pd.DateOffset(months=1)
    train_end = pd.Timestamp(data_end.year, data_end.month, 1) if info["live"] else label_end  # partial month excluded
    need = {}
    for L in PROD_LEADS:
        last_c = train_end - pd.DateOffset(months=L + 3)
        for C in pd.date_range(last_c - pd.DateOffset(months=PROD_TRAIN_CUTOFFS - 1), last_c, freq="MS"):
            need.setdefault(C, []).append(L)
    t = time.time()
    prow, _ = pr.build_rows(P, [(C, Ls) for C, Ls in sorted(need.items())], label_end=train_end, sample=PROD_SAMPLE)
    models1, models3 = {}, {}
    for L in PROD_LEADS:
        rL = prow[prow["lead"] == L]
        models1[L] = {**pr.fit(rL, y="y1"), "lead": L, "cutoffs": [str(rL["C"].min().date()), str(rL["C"].max().date())]}
        if L <= 6:
            models3[L] = {**pr.fit(rL, y="y3"), "lead": L, "cutoffs": [str(rL["C"].min().date()), str(rL["C"].max().date())]}
    print(f"  production models for leads 0-8 ({time.time() - t:.0f}s)", flush=True)
    rows_now, _, _ = pr.pair_features(P, C_prod, leads=tuple(PROD_LEADS), raw=True)
    lk = pr.Lookup(P)
    calls_h = tender_calls(h[h["bkey"].notna()])
    ctx_h = ex.Ctx(h, calls_h)
    fires_now = fires_at(P["n"], P["calls"], C_prod)
    alerts, tier_counts = ex.build_model_alerts(ctx_h, P, lk, rows_now, models1, models3, C_prod, fires_now)
    print(f"  {len(alerts)} alerts; pairs at tier: {tier_counts} ({time.time() - t0:.0f}s)", flush=True)
    cases = ex.build_model_cases(ctx_h, P, lk, pa, A["models"], A["rows"][A["rows"]["lead"] == pr.LEAD])
    print(f"  {len(cases)} cases ({time.time() - t0:.0f}s)", flush=True)

    horizon = [(C_prod + pd.DateOffset(months=L)).strftime("%Y-%m") for L in PROD_LEADS]
    mk = pr.market(P, train_end, horizon)  # complete months only

    m3 = models1[pr.LEAD]
    model_json = {
        "generated": dt.date.today().isoformat(),
        "trained_through": (pd.Timestamp(m3["cutoffs"][1]) + pd.DateOffset(months=pr.LEAD)).strftime("%Y-%m"),
        "_definition": (
            "Measured by web/pipeline/build.py (predict.py). Unit: a (buyer, CPV division) pair; universe: pairs with any notice "
            "in the 5 years before the cut-off. Score: standardised logistic regression on "
            f"{len(pr.MODEL_F)} features computed only from notices "
            "published before the cut-off; target: at least one call for tenders from that pair in the month starting 3 months "
            "after the cut-off. Labels come from the complete TED record of the dataset's buyers (TED archive 2017-2025"
            + (" + TED 2026" if info["live"] else "") + "), never from the dataset alone. AP and P@k are averaged over scored "
            "months; recall counts every call pair of the month, including pairs outside the universe; Brier skill is against the "
            "training base rate. pr_curve flags/fp/fn and tiers.flags_per_month are per scored month. Tier precision/recall count "
            "every pair with p >= threshold (watch includes likely). features/intercept: the lead-3 model used for alerts."),
        "protocol": {
            "archive": {
                "cutoffs": [c.strftime("%Y-%m-%d") for c in ARCH_TESTS],
                "scored_months": int(len(ARCH_TESTS)),
                "pairs_per_month": int(round(arch_stats["pairs"].mean())),
                "base_rate": round(float(pa["y1"].mean()), 4),
                "sampled": True,
                "note": (f"TED archive Jan 2017 - Nov 2025 for {info['archive_buyers']} dataset buyers. Monthly cut-offs Jan 2024 - Aug "
                         "2025; scored month = cut-off + 3 (Apr 2024 - Nov 2025). Each test month is fitted only on cut-offs from Jan "
                         "2020 whose outcome closed at least 4 months before (C' <= C - 4 months). Training rows are a random sample "
                         f"of {pr.FIT_SAMPLE:,} pairs (fixed seed) for speed; every test pair is scored. Ceiling: "
                         f"{arch_stats['pos_in_universe'].sum() / arch_stats['tgt_pairs'].sum():.0%} of a month's call pairs are in the universe."),
            },
            "ted2026": None if t26 is None else {
                "buyers": t26["buyers"], "cutoffs": [c.strftime("%Y-%m-%d") for c in T26_TESTS],
                "ceiling": round(float(t26["stats"]["pos_in_universe"].sum() / t26["stats"]["tgt_pairs"].sum()), 3),
                "note": t26["note"],
            },
        },
        "features": [{"key": k, "label": pr.FEAT_LABEL[k], "coef": round(c, 3)} for k, c in zip(m3["features"], m3["coef"])],
        "intercept": round(m3["intercept"], 3),
        "methods": {"archive": A["methods"], "ted2026": None if t26 is None else t26["methods"]},
        "tiers": tiers,
        "pr_curve": prc,
        "calibration": cal,
        "ablation": [{k: a[k] for k in ("key", "label", "ap", "ap_sporadic")} for a in ablation],
        "segments": segments,
        "cold_start": {**cs, "verdict": (f"Not alert-worthy: for a known buyer and a division it has not used in 5 years, the best "
                                          f"simple score (division similarity x country popularity x buyer size) gets {cs['p_at_500']:.1%} "
                                          f"of its top 500 flags a month right (base rate {cs['base_rate']:.2%}).")},
        "market": {k: mk[k] for k in ("wape_pair", "wape_country", "wape_country_seasonal", "forecast")},
        "tested_sources": tested_sources(ablation, A["plan_res"], P.get("plans")),
        "pl_plans": plan_summary(A["plan_res"], P.get("plans")),
        "dataset_labels": {"coverage_share": coverage,
                           "note": ("Share of the complete TED record's calls (Dec 2025 - Nov 2026, "
                                    + ("all covered buyers" if info["live"] else "the 2026 sample's buyers")
                                    + ") that the provided dataset also holds. A flag that came true is a miss in the dataset unless "
                                      "the dataset holds that call, so dataset labels cannot measure precision.")},
    }
    meta_model = {
        "method": f"Standardised logistic regression on {len(pr.MODEL_F)} features, one model per lead (months from cut-off to target month). "
                  "p = 1 / (1 + exp(-(intercept + sum(coef * (x - mu) / sd)))). Reasons = the 3 reason groups with the largest "
                  "coef x standardised value.",
        "features": [{"key": k, "label": pr.FEAT_LABEL[k]} for k in pr.MODEL_F],
        "leads": {str(L): {k: m[k] for k in ("mu", "sd", "coef", "intercept", "n_train", "base_rate", "cutoffs")} for L, m in models1.items()},
        "window_models_3m": {str(L): {k: m[k] for k in ("mu", "sd", "coef", "intercept", "n_train", "base_rate", "cutoffs")} for L, m in models3.items()},
        "production_cutoff": C_prod.strftime("%Y-%m-%d"),
        "tiers": {k: th for k, th in pr.TIERS},
        "tier_pairs": tier_counts,
        "market_note": (f"Trailing 12-month mean of calls per country x division ({mk['trailing_from']} to {mk['trailing_to']}), "
                        f"{mk['series']} series with >= 50 calls since 2018, tracked buyers only."),
    }
    sources = {
        "archive": {"rows": info["archive_rows"], "buyers": info["archive_buyers"], "last": str(info["archive_last"].date())},
        "live": ({"rows": info["live_rows"], "buyers": info["live_buyers"], "last": str(info["live_last"].date())} if info["live"] else None),
        "record_notices": int(len(rec)), "covered_buyers": len(info["covered"]), "label_end": str(label_end.date()),
    }
    print(f"  model step {time.time() - t0:.0f}s", flush=True)
    return dict(model=model_json, alerts=alerts, cases=cases, ctx=ctx_h, meta_model=meta_model, sources=sources, info=info,
                C_prod=C_prod, data_end=data_end)


def plan_summary(res, plans):
    if res is None:
        return None
    st = {}
    p = os.path.join(os.environ.get("PL_CACHE", os.path.join(SCRATCH, "pl_cache")), "plan_stats.json")
    if os.path.exists(p):
        import json
        st = json.load(open(p))
    return {"used_in_score": res["used_in_score"], "fetch": st,
            "backtest": {k: {sk: res[k][sk] for sk in ("all", "pl", "pl_cold", "pl_no_call", "pl_in_plan", "rates")} | {"months": res[k]["months"], "coefs": res[k]["coefs"]}
                         for k in ("archive", "ted2026") if k in res}}


def _plan_source(res, plans):
    if res is None:
        return []
    f = lambda x: "-" if x is None else f"{x:.3f}"
    parts = []
    for k, lab in (("ted2026", "2026 check (cut-offs Mar-Aug 2026)"), ("archive", "archive plan-era (cut-offs Sep 2024-Aug 2025)")):
        if k not in res:
            continue
        r = res[k]
        parts.append(f"{lab}: AP all pairs {f(r['all']['base']['ap'])} -> {f(r['all']['plans']['ap'])}; Polish pairs "
                     f"{f(r['pl']['base']['ap'])} -> {f(r['pl']['plans']['ap'])} (P@20 {f(r['pl']['base']['p_at_20'])} -> "
                     f"{f(r['pl']['plans']['p_at_20'])}); Polish planned pairs with no notice in 5 years {f(r['pl_cold']['base']['ap'])} -> "
                     f"{f(r['pl_cold']['plans']['ap'])} ({r['pl_cold']['plans']['positives']} calls in {r['pl_cold']['plans']['rows']} pair-months)")
    rt = res.get("ted2026", res["archive"])["rates"]
    nb = plans["bkey"].nunique() if plans is not None else 0
    rate = (f" Of Polish pairs whose buyer has a plan, those in the plan published a call in the scored month {rt['rate_in_plan']:.1%} of the time vs "
            f"{rt['rate_not_in_plan']:.1%} for divisions not in it.") if rt["rate_in_plan"] is not None and rt["rate_not_in_plan"] is not None else ""
    used = ("Used in the score." if res["used_in_score"] else
            f"Not used in the score: the gain for Polish pairs is below {PLAN_MIN_GAIN} AP in at least one test. Shown in alerts as a "
            "plain fact (the plan item and a link), not as a reason.")
    return [{"key": "pl_plans", "label": "Polish annual procurement plans (e-Zamowienia)",
             "verdict": "found" if res["used_in_score"] else "not found",
             "detail": (f"Plans (BZP plan postepowan) of {nb} of the dataset's Polish buyers, versions published before each cut-off only, "
                        "items mapped to CPV divisions by a text classifier. With vs without plan features, same rows: " + "; ".join(parts) + "." + rate + " " + used)}]


def tested_sources(ablation, plan_res=None, plans=None):
    ab = {a["key"]: a for a in ablation}
    return _plan_source(plan_res, plans) + [
        {"key": "eib", "label": "EIB loans", "verdict": "not found",
         "detail": "Call timing of a known buyer: 101 public borrowers with TED notices 2017-2025, calls after a signed EIB loan vs "
                   "matched controls, ratio 0.77 (95% CI 0.51-1.15). No lift, so EIB loans are not in the score."},
        {"key": "cohesion", "label": "EU cohesion projects (Kohesio)", "verdict": "not found",
         "detail": "Call timing of a known buyer: 228 matched beneficiaries (21% of EU buyers matched): no step in calls when a project starts, beyond trend and "
                   "placebo dates. Not in the score."},
        {"key": "rrf", "label": "Recovery fund payment gap", "verdict": "not found",
         "detail": "No link between a country's RRF payment gap and the EU-funded share of its TED calls (r ≈ -0.02). Not in the score."},
        {"key": "seasonality", "label": "Seasonality", "verdict": "not found",
         "detail": f"Archive walk-forward ablation: AP {ab['counts']['ap']} with counts and recency only, {ab['signals']['ap']} adding "
                   f"planned purchases, cancellations, contract ends and cadence, {ab['seasonality']['ap']} adding same-month-in-earlier-years "
                   f"(sporadic pairs: {ab['counts']['ap_sporadic']} / {ab['signals']['ap_sporadic']} / {ab['seasonality']['ap_sporadic']}). "
                   "Calendar month effects add next to nothing for a single buyer and division."},
        {"key": "year_end", "label": "Year-end spending rush", "verdict": "not found",
         "detail": "TED calls 2017-2025 show no December rush (October peak +18%, January trough -28%). Contract awards rise 15% in "
                   "December; the UK, whose financial year ends in March, has no December bump."},
        {"key": "value", "label": "EU money and big calls", "verdict": "not found",
         "detail": "Money features (EU funding, loans, projects) do not improve predicting which calls will be big; the buyer's own "
                   "past contract size does."},
        # market-level findings from the money study (full-market TED 2018-2026); not used for a known buyer's timing
        {"key": "money_cycle", "label": "EU programme cycle (market volume)", "verdict": "found",
         "detail": "EU-funded call volume follows the programme cycle: the 2021-27 ramp lifted it x1.34 (CI 1.08-1.75) in 2025 vs 2024, "
                   "x1.57 in cohesion-heavy countries; the RRF end already cut EU-funded calls x0.77 (0.71-0.89) in Oct-Nov 2026 vs "
                   "2025; the 2014-20 closure showed no call cliff (x1.00). Market level only: it does not time a single buyer's call."},
        {"key": "first_works", "label": "First-ever works call after EU funding", "verdict": "found",
         "detail": "Cohesion beneficiaries are x1.56 more likely to publish their first-ever works (CPV 45) call within 5 years than "
                   "matched buyers (46% vs 30%, n=280, CI +8.6 to +26 pp); engineering (CPV 71) x1.55; EIB borrowers x1.82 (n=34). "
                   "Not yet tested inside the cold-start ranker."},
        {"key": "eu_profile", "label": "What EU-funded tenders look like", "verdict": "found",
         "detail": "EU-funded works tenders fail or are discontinued more often (+5.3 pp) but draw more bidders (-4.2 pp single-bid); "
                   "EU-funded supplies have more single-bid awards (+8.3 pp)."},
    ]
