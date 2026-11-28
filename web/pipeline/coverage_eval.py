"""Coverage-restricted evaluation of the forecasting model: how well does it do where our sources hold data?

    DATA_DIR=<folder with notices.parquet> TED_CACHE=<ted_cache> python web/pipeline/coverage_eval.py

Writes web/src/data/coverage.json. Never touches model.json (the headline numbers stay there).

Same model, same walk-forward protocol and same cut-offs as model.json (modelrun.evaluate / predict.compare are
imported, not copied). Only the scoring changes: a target call pair (bkey, division) in the scored month counts as
"covered" when our sources held at least one notice of any type for that pair before the cut-off (strict), or for
that buyer in any division (loose). Sources = the dataset (all its portals) + TED archive + TED 2026 file, each
notice counted only if published before the cut-off. Uncovered call pairs leave the positives (recall denominator);
candidate pairs that are only uncovered positives leave the candidate set (they are not turned into negatives).
"""
import datetime as dt
import json
import math
import os
import sys
import time

import numpy as np
import pandas as pd

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import modelrun as mr  # noqa: E402
import predict as pr  # noqa: E402
from load import load_history  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(os.path.dirname(HERE), "src", "data", "coverage.json")
PR_THS = [0.05, 0.1, 0.2, 0.3, 0.5, 0.7]
UNIVERSES = ("full", "strict", "loose")


def known_before(h, C):
    """Pairs and buyers with at least one notice (any type, any source) published before C."""
    v = h[(h["d"] < C) & h["bkey"].notna()]
    pairs = set(zip(v.loc[v["dv"].notna(), "bkey"], v.loc[v["dv"].notna(), "dv"].astype(str)))
    return pairs, set(v["bkey"])


def coverage_masks(h, P, preds, tests):
    """Per test cut-off: target call pairs (from the complete TED record, as in predict.labels) and whether each
    is covered; plus a covered flag for every scored candidate row. Returns (tgt per universe, row masks, counts)."""
    tgt = {u: {} for u in UNIVERSES}
    rowmask = {u: np.ones(len(preds), bool) for u in UNIVERSES}
    cnt = {u: dict(pairs=0, calls=0) for u in UNIVERSES}
    cnt.update(in_universe=0, strict_not_in_universe=0, cand_rows=0, cand_dropped_strict=0, cand_dropped_loose=0)
    for C in tests:
        C = pd.Timestamp(C)
        M0 = C + pd.DateOffset(months=pr.LEAD)
        tg = pr._between(P["calls"], M0, M0 + pd.DateOffset(months=1))
        kp, kb = known_before(h, C)
        pk = list(zip(tg["bkey"], tg["dv"]))
        call_cov = {"full": np.ones(len(tg), bool),
                    "strict": np.fromiter((k in kp for k in pk), bool, len(pk)),
                    "loose": tg["bkey"].isin(kb).to_numpy()}
        pairs = pd.DataFrame({"bkey": tg["bkey"].to_numpy(), "dv": tg["dv"].to_numpy(), **call_cov}).groupby(pr.KEY).max()
        m = (preds["C"] == C).to_numpy()
        te = preds.loc[m]
        tk = list(zip(te["bkey"].astype(str), te["dv"].astype(str)))
        univ = set(tk)
        cand = {"full": np.ones(len(te), bool),
                "strict": np.fromiter((k in kp for k in tk), bool, len(tk)),
                "loose": te["bkey"].astype(str).isin(kb).to_numpy()}
        for u in UNIVERSES:
            tgt[u][C] = int(pairs[u].sum())
            cnt[u]["pairs"] += int(pairs[u].sum())
            cnt[u]["calls"] += int(call_cov[u].sum())
            # drop only candidates that are uncovered AND positive; uncovered negatives would stay (none occur, see counts)
            drop = ~cand[u] & (te["y1"].to_numpy() == 1)
            rowmask[u][np.flatnonzero(m)[drop]] = False
        cnt["cand_rows"] += len(te)
        cnt["cand_dropped_strict"] += int((~cand["strict"]).sum())
        cnt["cand_dropped_loose"] += int((~cand["loose"]).sum())
        inu = np.fromiter((k in univ for k in pairs.index), bool, len(pairs))
        cnt["in_universe"] += int(inu.sum())
        cnt["strict_not_in_universe"] += int((pairs["strict"].to_numpy() & ~inu).sum())
    return tgt, rowmask, cnt


def ap_all_positives(te, p, tgt_by_C):
    """AP counting every target pair of the month: pairs outside the candidate set are never retrieved, so per month
    AP_all = AP_candidates x (positives among candidates / all positives). The headline AP (model.json) is AP_candidates."""
    d = pd.DataFrame({"C": te["C"].to_numpy(), "y": te["y1"].to_numpy(), "p": p})
    out = []
    for C, g in d.groupby("C"):
        if g["y"].sum() == 0:
            continue
        out.append(pr.average_precision_score(g["y"], g["p"]) * g["y"].sum() / tgt_by_C[C])
    return round(float(np.mean(out)), 3)


def score(preds, tgt, rowmask, cnt, budget_ok=True):
    res = {}
    for u in UNIVERSES:
        te = preds[rowmask[u]].reset_index(drop=True)
        p = te["model"].to_numpy()
        mm = pr.method_metrics(te, p, tgt[u], te["clim"].to_numpy(), budget_ok=budget_ok)
        tt = pr.threshold_table(te, p, tgt[u], PR_THS)
        tiers = []
        for key, th in pr.TIERS:
            x = next(r for r in tt if r["threshold"] == th)
            tiers.append({"key": key, "threshold": th, "precision": x["precision"], "recall": x["recall"], "flags_per_month": x["flags"]})
        res[u] = {"calls": cnt["full"]["pairs"], "covered_calls": cnt[u]["pairs"],
                  "share_covered": round(cnt[u]["pairs"] / cnt["full"]["pairs"], 3),
                  "call_tenders": cnt["full"]["calls"], "covered_call_tenders": cnt[u]["calls"],
                  "share_covered_tenders": round(cnt[u]["calls"] / cnt["full"]["calls"], 3),
                  "candidate_rows": int(len(te)),
                  **{k: mm[k] for k in ("ap", "p_at_20", "p_at_100", "p_at_500", "recall_at_2000")},
                  "ap_all_positives": ap_all_positives(te, p, tgt[u]),
                  "ceiling": round(int((te["y1"] == 1).sum()) / sum(tgt[u].values()), 3),
                  "tiers": tiers, "pr_curve": tt}
    return res


def clean(o):
    if isinstance(o, dict):
        return {k: clean(v) for k, v in o.items()}
    if isinstance(o, (list, tuple)):
        return [clean(v) for v in o]
    if isinstance(o, float) and math.isnan(o):
        return None
    if hasattr(o, "item") and not isinstance(o, (str, bytes)):
        return o.item()
    return o


def main():
    t0 = time.time()
    data_dir = os.environ.get("DATA_DIR")
    if not data_dir:
        sys.exit("set DATA_DIR to the folder with notices.parquet")
    h, info = load_history(data_dir)
    if not info["archive"] or not info["live"]:
        sys.exit("needs both ted_history.parquet and ted_2026.parquet in TED_CACHE (same record as model.json)")
    rec, label_end = mr.record(h, info)
    P = pr.prep(rec)
    print(f"  record {len(rec)} notices, labels before {label_end.date()} ({time.time() - t0:.0f}s)", flush=True)

    # the exact protocol of modelrun.run(): one set of feature rows, archive tests, then the 2026 tests on the same rows
    row_cutoffs = list(pd.date_range(mr.ROW_FROM, mr.T26_TESTS[-1], freq="MS"))
    A = mr.evaluate(P, label_end, row_cutoffs, mr.ARCH_TESTS, mr.SHADOW_FROM, "archive")
    pt, _, _ = pr.compare(A["rows"], A["stats"], mr.T26_TESTS, A["runs"], tag="2026")
    print(f"  walk-forward done ({time.time() - t0:.0f}s)", flush=True)

    out_p, check = {}, {}
    for name, preds, tests in (("archive", A["preds"], mr.ARCH_TESTS), ("ted2026", pt, mr.T26_TESTS)):
        tgt, rowmask, cnt = coverage_masks(h, P, preds, tests)
        res = score(preds, tgt, rowmask, cnt)
        out_p[name] = {"cutoffs": [c.strftime("%Y-%m-%d") for c in tests], "scored_months": len(tests),
                       "universes": res,
                       "candidates_not_covered": {"strict": cnt["cand_dropped_strict"], "loose": cnt["cand_dropped_loose"],
                                                  "of": cnt["cand_rows"]},
                       "covered_outside_candidates": cnt["strict_not_in_universe"]}
        check[name] = {k: res["full"][k] for k in ("ap", "p_at_100", "recall_at_2000")}
        print(f"  {name}: " + " | ".join(f"{u} share {res[u]['share_covered']} AP {res[u]['ap']} P@100 {res[u]['p_at_100']} "
                                           f"R@2000 {res[u]['recall_at_2000']}" for u in UNIVERSES), flush=True)
        print(f"    candidates not covered: strict {cnt['cand_dropped_strict']}, loose {cnt['cand_dropped_loose']} of "
              f"{cnt['cand_rows']}; strict-covered call pairs outside the candidate set: {cnt['strict_not_in_universe']}", flush=True)

    doc = {
        "generated": dt.date.today().isoformat(),
        "_definition": (
            "Measured by web/pipeline/coverage_eval.py with the same model, walk-forward protocol and cut-offs as model.json "
            "(lead 3: scored month = cut-off + 3). A call = a (buyer, CPV division) pair with at least one call for tenders in "
            "the scored month in the complete TED record of the dataset's buyers (calls and covered_calls count pair-months; "
            "call_tenders counts tenders). Strict coverage: our sources held at least one notice of any type for that buyer "
            "and division published before the cut-off. Loose coverage: our sources held at least one earlier notice from "
            "that buyer in any division. Sources = the provided dataset (TED and national portals) + TED archive 2017-2025 + "
            "TED 2026 file; notices published on or after the cut-off never count. Uncovered calls are removed from the "
            "positives; candidate pairs that are only uncovered positives are removed from the candidate set, not counted as "
            "negatives. Precision = true positives / flags; flags only ever come from candidate pairs (pairs with a TED "
            "notice in the 5 years before the cut-off), and every candidate pair is covered by construction, so precision, "
            "P@k and AP over candidates cannot change: only recall (and ap_all_positives, which charges calls outside the "
            "candidate set as never found) change. ceiling = share of the universe's calls that are candidates. Tiers: "
            "likely p >= 0.5, watch p >= 0.2 (watch includes likely); flags_per_month per scored month. Full = the "
            "headline universe of model.json; covered numbers are a diagnostic, not the result."),
        "limits": (
            "False positives may not all be real: a flagged pair whose call was published only on a national portal "
            "(below the EU threshold, or not republished on TED) counts as a miss here, because labels come from TED alone. "
            "National portal data was not fetched for this check, so precision may be understated by an unknown amount."),
        "full_matches_model_json": check,
        "protocols": out_p,
    }
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(clean(doc), f, ensure_ascii=False, indent=1, allow_nan=False)
    print(f"  wrote {os.path.relpath(OUT, os.path.dirname(HERE))} ({time.time() - t0:.0f}s)")


if __name__ == "__main__":
    main()
