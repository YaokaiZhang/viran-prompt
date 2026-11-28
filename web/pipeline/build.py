"""DRAWDOWN data build.

    DATA_DIR=<folder with notices.parquet + documents.parquet> python web/pipeline/build.py

Writes web/src/data/backtest.json and web/src/data/real/*.json. Deterministic for a given dataset.
"""
import datetime as dt
import json
import math
import os
import sys
import time

import pandas as pd

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import backtest as bt_mod  # noqa: E402
import export as ex  # noqa: E402
import modelrun  # noqa: E402
import ted_tallinn  # noqa: E402
from load import load, load_raw_count, tender_calls  # noqa: E402
from rules import RULES, RULE_KEYS  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
WEB = os.path.dirname(HERE)
OUT = os.path.join(WEB, "src", "data", "real")
BACKTEST = os.path.join(WEB, "src", "data", "backtest.json")
MODEL = os.path.join(WEB, "src", "data", "model.json")


def clean(o):
    """NaN/NaT -> null, numpy scalars -> Python, so the JSON is strict."""
    if isinstance(o, dict):
        return {k: clean(v) for k, v in o.items()}
    if isinstance(o, (list, tuple)):
        return [clean(v) for v in o]
    if isinstance(o, float) and math.isnan(o):
        return None
    if hasattr(o, "item") and not isinstance(o, (str, bytes)):
        return clean(o.item())
    if o is pd.NaT or o is pd.NA:
        return None
    return o


def write(path, obj):
    obj = clean(obj)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, separators=(",", ":"), default=str, allow_nan=False)
    print(f"  wrote {os.path.relpath(path, WEB)} ({os.path.getsize(path) / 1024:.0f} KB)")


def pct(a, b):
    return None if not b else round(100.0 * a / b, 1)


def backtest_json(r, tallinn):
    t = r["totals"]
    old = json.load(open(BACKTEST)) if os.path.exists(BACKTEST) else {}
    rolling = old.get("rolling", {})
    rolling.update({
        "_definition": "Walk-forward test. At each cut-off (1st of the month, Mar-Aug 2026) Drawdown sees only notices "
                       "published before that day. It flags (buyer, CPV division) pairs whose rule window covers the month "
                       "3 months later (Jun-Nov 2026). Calls published in that month are scored. Before each cut-off it "
                       "re-weights every rule by its hit rate on earlier months whose outcome was already known, and switches "
                       "off rules that do worse than the naive baseline.",
        "data_from": "Dec 2025", "first_cutoff": "1 Mar 2026", "last_cutoff": "1 Aug 2026", "lead_months": 3,
        "matching": "A call counts as flagged when its buyer (country + normalised buyer name) and its main CPV division "
                    "(first 2 digits) match a pair flagged at the cut-off. Tender = first call notice of a tender_id.",
        "shadow_start": "1 Jul 2025",
    })
    return {
        "status": "measured",
        "note": "Measured by web/pipeline/build.py on the PromptHack 05 sample (12,850 tenders). The sample holds only a slice "
                "of each buyer's history, so at most matchable_pct of a month's calls come from a buyer + CPV division seen "
                "before the cut-off; no method using this data can flag more. Nov 2026 is partial (data ends 26 Nov 2026).",
        "baseline_label": "Repeat buyer: published a call in this CPV division before the cut-off",
        "baseline_note": "A literal 'same month last year' guess is not usable: TED history in the data starts Dec 2025, so last "
                         "year's months are mostly missing. Its numbers are still reported per month as same_month_last_year_pct.",
        "rolling": rolling,
        "monthly": r["monthly"],
        "headline": {
            "_definition": "All six scored months pooled: share of calls (tenders) whose buyer + CPV division Drawdown had flagged at "
                           "the cut-off, i.e. at least 3 months before publication, using only data published before the cut-off; "
                           "vs the repeat-buyer baseline. Unmatchable calls (no buyer/CPV, or buyer never seen) count as misses.",
            "min_lead_months": 3,
            "drawdown_pct": pct(t["dd"], t["t"]), "baseline_pct": pct(t["bl"], t["t"]),
            "matchable_pct": pct(sum(m["matchable_pct"] * m["tenders"] / 100 for m in r["monthly"]), t["t"]),
            "baseline_same_budget_pct": pct(t["blb"], t["t"]),
            "same_month_last_year_pct": pct(t["ly"], t["t"]),
            "static_weights_pct": pct(t["st"], t["t"]),
        },
        "tenders_scored": t["t"],
        "hit_rate": {"_definition": "Same as headline, as a fraction (recall of calls, >=3-month lead).",
                     "baseline": round(t["bl"] / t["t"], 3), "drawdown": round(t["dd"] / t["t"], 3)},
        "precision": {"_definition": "Of the (buyer, CPV division) pairs flagged for a scored month, share that published at least "
                                     "one call in that month. Pooled over the six months.",
                      "drawdown": round(t["ddh"] / t["ddf"], 3), "baseline": round(t["blh"] / t["blf"], 3),
                      "baseline_same_budget": round(t["blbh"] / t["ddf"], 3),
                      "static_weights": round(t["sth"] / t["stf"], 3),
                      "drawdown_flags": t["ddf"], "baseline_flags": t["blf"], "static_flags": t["stf"]},
        "same_budget": {"_definition": "Fair-size comparison: the baseline restricted to its top-N pairs (most past calls, then most "
                                       "recent), N = number of pairs Drawdown flagged that month.",
                        "drawdown_pct": pct(t["dd"], t["t"]), "baseline_pct": pct(t["blb"], t["t"])},
        "brier_skill": r["brier"]["skill"],
        "brier": {"_definition": "Mean squared error of the monthly probability per pair over all pairs known before the cut-off. "
                                 "Drawdown p = sum of active rule weights (capped 0.95), else its learned rate for unflagged pairs; "
                                 "baseline p = its learned hit rate if flagged, else its learned rate for unflagged pairs. "
                                 "Skill = 1 - Brier(Drawdown) / Brier(baseline).", **r["brier"]},
        "precision_at_k": [{**p, "_definition": "Mean over the six cut-offs of the share of the top-k pairs that published a call in "
                                                "the scored month. Drawdown ranks by score; baseline by number of past calls, then recency."} if i == 0 else p
                           for i, p in enumerate(r["precision_at_k"])],
        "new_pair_lift": {
            "_definition": "First-time pairs (buyer never published a call in that CPV division before the cut-off). Lift = share of "
                           "Drawdown's first-time flags that came true / share of all candidate first-time pairs of known buyers "
                           "(known buyer x division) that came true. The baseline cannot flag first-time pairs at all.",
            "drawdown": round((t["new_flag_hit"] / t["new_flag"]) / (t["new_cand_hit"] / t["new_cand"]), 1) if t["new_flag"] else None,
            "baseline": None,
            "drawdown_precision": round(t["new_flag_hit"] / t["new_flag"], 4) if t["new_flag"] else None,
            "candidate_base_rate": round(t["new_cand_hit"] / t["new_cand"], 5),
            "first_time_calls": t["newt"], "first_time_calls_flagged": t["newdd"],
        },
        "self_improving": {
            "_definition": "Learned = rule weights re-estimated before every cut-off from closed months only (Beta(1,9) smoothing), "
                           "rules below the baseline's own hit rate switched off. Static = all five rules on with the prior "
                           "weight 0.10. Same cut-offs, same scoring.",
            "learned": {"pct": pct(t["dd"], t["t"]), "precision": round(t["ddh"] / t["ddf"], 3), "flags": t["ddf"]},
            "static": {"pct": pct(t["st"], t["t"]), "precision": round(t["sth"] / t["stf"], 3), "flags": t["stf"]},
            "weights_by_cutoff": r["weights_log"],
            "verdict": None,
        },
        "tallinn_ted_matches": tallinn["matches"],
        "tallinn_ted_matches_definition": tallinn["definition"],
    }


def cliff_note(cliff):
    sh = {x["month"]: x["eu_share"] for x in cliff["total"][:-1] if x["calls"] >= 200}
    lo, hi = min(sh, key=sh.get), max(sh, key=sh.get)
    return (f"In this dataset's TED sample (full months with >= 200 calls) the EU-funded share of calls ranges from {sh[lo]:.0%} "
            f"({lo}) to {sh[hi]:.0%} ({hi}). The sample is a slice of TED, so read the share, not the counts; the market-wide "
            f"change in EU-funded calls is measured on full TED in eu_cycle.json. Last month ({cliff['months'][-1]}) is partial.")


def caveats(M, n):
    end = ex.ymd(n["d"].max())
    if M is None:
        return [
            "The dataset is a sample: most buyers appear with only one or two tenders, so only ~10% of a month's calls come from a "
            "buyer + CPV division seen before. All recall numbers are bounded by that.",
            "TED history starts Dec 2025; earlier history comes from national portals only.",
            "Buyer matching is by country + normalised buyer name; CPV matching by division (2 digits) of the main CPV code.",
            "Values can be framework ceilings or placeholders; currencies are as published.",
            "Nov 2026 is a partial month (data ends " + end + ").",
        ]
    out = [
        "Selection bias: the TED archive was fetched only for buyers that appear in the dataset, so every number describes those "
        "buyers (mostly larger, repeat public buyers), not all EU buyers.",
        "Buyer matching: TED notices are kept when the TED buyer name equals the dataset's spelling after normalisation (country + "
        "lowercase, no accents or punctuation). Buyers that renamed, or publish under other spellings, have gaps in their history.",
        "CPV matching is by division (2 digits) of the main CPV code; a pair is (buyer, division).",
        "The dataset alone cannot score precision: it holds only a few percent of its buyers' TED calls, so labels come from the "
        "complete TED record instead.",
        "EIB loans, cohesion projects, recovery-fund payments and calendar seasonality were tested and add nothing to the score.",
        "Documents exist only from about Jun 2026, so no document-based signal could be tested at a 3-month lead.",
        "Values can be framework ceilings or placeholders; currencies are as published.",
        "Data ends " + end + "; Nov 2026 is partial.",
    ]
    if not M["info"]["live"]:
        out.insert(0, "This build ran without the TED 2026 file: alerts are computed from the TED archive (to Nov 2025) plus the "
                      "dataset's own 2026 notices, which hold only a few percent of 2026 calls. Recent activity is under-counted, "
                      "so 2027 chances are too low for most pairs.")
    return out


def main():
    t0 = time.time()
    data_dir = os.environ.get("DATA_DIR")
    if not data_dir:
        sys.exit("Set DATA_DIR to the folder holding notices.parquet and documents.parquet")
    os.makedirs(OUT, exist_ok=True)
    print("loading ...")
    n = load(data_dir)
    calls = tender_calls(n)
    counts = load_raw_count(data_dir)
    print(f"  {len(n)} dated notices, {len(calls)} tenders with a call ({time.time() - t0:.1f}s)")

    print("backtest ...")
    r = bt_mod.run_backtest(n, calls)
    print(f"  done ({time.time() - t0:.1f}s)")

    try:
        tallinn = {"matches": ted_tallinn.fetch(), "definition": ted_tallinn.DEFINITION}
        print(f"  TED API: {len(tallinn['matches'])} Tallinn matches")
    except Exception as e:  # network is optional: keep what the last successful run wrote
        old = json.load(open(BACKTEST)) if os.path.exists(BACKTEST) else {}
        tallinn = {"matches": old.get("tallinn_ted_matches"), "definition": old.get("tallinn_ted_matches_definition")}
        print(f"  TED API unreachable ({e}); kept previous tallinn_ted_matches")
    b = backtest_json(r, tallinn)
    sm = b["self_improving"]
    first, last = r["monthly"][0], r["monthly"][-2]  # last full month = Oct 2026
    off = [k for k in RULE_KEYS if all(not w["rules"][k]["on"] for w in r["weights_log"])]
    sm["verdict"] = (
        f"Learning cut the flag list from {sm['static']['flags']} to {sm['learned']['flags']} pairs and raised precision from "
        f"{sm['static']['precision']:.3f} to {sm['learned']['precision']:.3f}, at the cost of recall "
        f"({sm['static']['pct']}% -> {sm['learned']['pct']}%). The gain comes from switching off "
        f"{', '.join(off) or 'no rule'}: measured hit rate below the baseline's at every cut-off. Month-on-month, the hit rate did not climb "
        f"({first['month']}: {first['drawdown_pct']}%, {last['month']}: {last['drawdown_pct']}%).")
    write(BACKTEST, b)

    now = n["d"].max() + pd.Timedelta(days=1)
    fw, fb = r["final_weights"], r["final_baseline_rate"]
    ctx = ex.Ctx(n, calls)
    stops = ex.build_stops(ctx, now)
    cliff = ex.build_cliff(data_dir)
    print("model (TED record) ...")
    M = modelrun.run(n, data_dir)
    if M is None:  # no TED cache: fall back to the rule-based alerts and cases
        print("alerts (rules) ...")
        alerts = ex.build_alerts(ctx, fw, now, horizon_end=pd.Timestamp("2027-12-31"))
        cases = ex.build_cases(ctx, r)
        buyers = ex.build_buyers(ctx, alerts, stops, cases)
    else:
        alerts, cases = M["alerts"], M["cases"]
        buyers = ex.build_buyers(M["ctx"], alerts, stops, cases, max_notices=12)
        write(MODEL, M["model"])

    if M is not None:
        hz = [k for k in alerts[0]["p_month"]] if alerts else []
        alerts_file = {
            "generated_from": ex.ymd(M["data_end"] + pd.Timedelta(days=1)), "window_start": hz[0] if hz else None,
            "horizon_end": hz[-1] if hz else None, "method": "model",
            "_definition": (
                "Forecasting model (web/pipeline/predict.py) applied at the " + ex.ymd(M["C_prod"]) + " cut-off to every (buyer, CPV "
                "division) pair with a notice in the last 5 years, using the complete TED record of the dataset's buyers. "
                "p_month = the model's chance of at least one call from this pair in that month (one model per lead, trained on "
                "recent months whose outcome is known). probability = p at peak_month. tier: likely if probability >= 0.5, watch if "
                ">= 0.2 (measured precision in model.json). window = the 3 months around the peak; p_window_3m = chance of at "
                "least one call in that window (a separate 3-month model, not a product of monthly chances). reasons = the "
                "biggest contributions to the score (coef x standardised value), with evidence notices. rules = the old rules "
                "that also fire in the window (evidence only, not in the score). Max 2 alerts per buyer; the top pairs of each tier."),
            "alerts": alerts, "stops": stops}
        write(os.path.join(OUT, "alerts.json"), alerts_file)
    else:
      write(os.path.join(OUT, "alerts.json"), {
        "generated_from": ex.ymd(now), "window_start": (now + pd.offsets.MonthBegin(0)).strftime("%Y-%m"),
        "horizon_end": "2027-12",
        "_definition": "Rules run on all data (published up to " + ex.ymd(n["d"].max()) + ") with the weights learned in the "
                       "backtest. probability = sum of the weights of the active rules that fired on this buyer + CPV division "
                       "(capped 0.95): each weight is that rule's measured monthly hit rate, so read it as 'chance of a call in "
                       "a given month of the window'. Max 2 alerts per buyer, max 25 per leading rule.",
        "alerts": alerts, "stops": stops})
    if M is not None:
        write(os.path.join(OUT, "cases.json"), {
            "_definition": "Real outcomes from the model's walk-forward test on the TED archive (cut-offs Jan 2024 - Aug 2025). "
                           "hit: at the cut-off, using only earlier notices, the model gave p >= 0.5 for a call from this buyer in this "
                           "CPV division in the month 3 months later, and the call came that month (tender). false_alarm: one of the "
                           "highest-p pairs with no call in that month or the 3 months after. missed: a call came, but the model gave "
                           "p < 0.1. signal = the evidence notice behind the top reason (rule = closest old rule). Showcase choice: "
                           "one per buyer, max 2 per country and division; metrics use every pair.",
            "cases": cases})
    else:
      write(os.path.join(OUT, "cases.json"), {
        "_definition": "Real outcomes from the rolling backtest. hit: flagged at a cut-off using only earlier notices, and a call "
                       "from that buyer in that CPV division was published in the month scored (3 months after the cut-off). "
                       "false_alarm: flagged with a high score, but no call came by the end of the data. missed: a call from a "
                       "buyer + category seen before, which no rule flagged.",
        "cases": cases})
    write(os.path.join(OUT, "buyers.json"), buyers)
    write(os.path.join(OUT, "cliff.json"), {
        "_definition": "TED calls for tenders per month and country since Dec 2025. eu_funded = eForms flag 'eu-funds' (the notice "
                       "says the contract is EU-financed; the programme is not named, so the recovery fund cannot be isolated). "
                       "rrf_mentions = calls whose title/description name the recovery fund (RRF / NextGenerationEU / PNRR / PRR / "
                       "KPO / PRTR etc.; keyword match, may over- or under-count). Raw counts depend on how the sample was drawn, "
                       "so read eu_share, not the totals.",
        "note": cliff_note(cliff),
        **cliff})

    rule_stats = {
        "PIN": ex.lead_stats(n, calls, n["pin"]),
        "RELAUNCH": ex.lead_stats(n, calls, n["t"].eq("cancellation")),
        "EXPIRY": ex.expiry_stats(n, calls),
        "CADENCE": ex.cadence_stats(calls),
        "NEIGHBOUR": {},
    }
    last_m = {k: {"flags": sum(m["per_rule"][k]["flags"] for m in r["monthly"]),
                  "hits": sum(m["per_rule"][k]["hits"] for m in r["monthly"])} for k in RULE_KEYS}
    for k in RULE_KEYS:
        rule_stats[k]["backtest_flags"] = last_m[k]["flags"]
        rule_stats[k]["backtest_hits"] = last_m[k]["hits"]
        rule_stats[k]["backtest_precision"] = round(last_m[k]["hits"] / last_m[k]["flags"], 3) if last_m[k]["flags"] else None
    dated = n["d"]
    write(os.path.join(OUT, "meta.json"), {
        "generated": dt.date.today().isoformat(),
        "dataset": {**counts, "dated_notices": int(len(n)), "tenders_with_call": int(len(calls)),
                    "first_published": ex.ymd(dated.min()), "last_published": ex.ymd(dated.max()),
                    "ted_from": ex.ymd(n.loc[(n["source"] == "ted") & (n["d"] >= "2025-12-01"), "d"].min()),
                    "notice_types": {k: int(v) for k, v in n["t"].value_counts().items()}},
        "rules": [{**rr, "stats": rule_stats[rr["key"]], "weight": round(fw[rr["key"]]["weight"], 4),
                   "on": fw[rr["key"]]["on"], "weight_hits": fw[rr["key"]]["hits"], "weight_flags": fw[rr["key"]]["flags"]}
                  for rr in RULES],
        "baseline_hit_rate": round(fb, 4),
        "documents_rule": "Not implemented: documents exist only for procedures from ~Jun 2026, so a document-based rule "
                          "could not be backtested at a >=3-month lead.",
        "caveats": caveats(M, n),
        "counts": {"alerts": len(alerts), "stops": len(stops), "cases": len(cases), "buyers": len(buyers)},
        **({} if M is None else {
            "model": M["meta_model"],
            "sources": {
                **M["sources"],
                "notes": [
                    "Dataset: PromptHack 05 notices.parquet (TED from Dec 2025 plus national portals; a few percent of its buyers' TED calls).",
                    "TED archive 2017-01 to 2025-11 for the dataset's buyers, from the open TED API (web/pipeline/ted_history.py).",
                    "TED 2025-12 to 2026-11 for the same buyers (ted_2026.parquet)" + ("" if M["info"]["live"] else
                        " - NOT available for this build: 2026 features use the dataset's own notices, and the 2026 check uses a "
                        "random sample of buyers fetched by the ML review."),
                    "EIB loans, Kohesio cohesion projects and RRF payments were tested and left out of the score (see model.json tested_sources).",
                ],
            },
        }),
    })
    print(f"done in {time.time() - t0:.1f}s")


if __name__ == "__main__":
    main()
