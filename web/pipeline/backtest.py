"""Rolling (walk-forward) backtest with self-calibrating rule weights.

At cut-off C only notices published before C are visible. A (buyer, CPV division) pair is "flagged
for month M" (M = C + 3 months) when a rule's predicted window overlaps M. A call published in M
counts as "seen coming" when its own (buyer, division) pair was flagged at C, i.e. >= 3 months ahead.

Self-improvement: the same rules are also run at earlier "shadow" cut-offs (monthly from Jul 2025).
At cut-off C a rule's weight is its hit rate on every shadow month whose outcome month had fully
closed before C (Beta(1,9) smoothing, i.e. a 10% prior). A rule stays on only if its weight is at
least the naive baseline's own hit rate measured the same way. Nothing from the scored month is used.
"""
import numpy as np
import pandas as pd

from rules import RULE_KEYS, fires_at, overlapping

PRIOR_A, PRIOR_B = 1.0, 9.0          # Beta prior: 10% hit rate before any evidence
STATIC_W = PRIOR_A / (PRIOR_A + PRIOR_B)
SHADOW_START = pd.Timestamp("2025-07-01")
TEST_CUTOFFS = pd.date_range("2026-03-01", "2026-08-01", freq="MS")
LEAD = 3


def month_window(C):
    M0 = C + pd.DateOffset(months=LEAD)
    return M0, M0 + pd.DateOffset(months=1)


def smooth(h, f):
    return (h + PRIOR_A) / (f + PRIOR_A + PRIOR_B)


class Run:
    """Everything computed at one cut-off (shadow or test)."""

    def __init__(self, n, calls, C):
        self.C = C
        self.M0, self.M1 = month_window(C)
        self.closes = self.M1  # outcome fully known on this date
        self.fires = fires_at(n, calls, C)
        self.ov = overlapping(self.fires, self.M0, self.M1)
        vc = calls[calls["d"] < C]
        self.base = vc.dropna(subset=["bkey", "dv"]).groupby(["bkey", "dv"]).agg(k=("tid", "size"), last=("d", "max"))
        self.base_pairs = set(self.base.index)
        tgt = calls[(calls["d"] >= self.M0) & (calls["d"] < self.M1)]
        self.tgt = tgt
        self.pos = set(zip(tgt["bkey"], tgt["dv"])) - {(None, None)}
        vis = n[(n["d"] < C) & n["bkey"].notna() & n["dv"].notna()]
        self.known = set(zip(vis["bkey"], vis["dv"]))
        self.known_buyers = set(vis["bkey"])
        self.rule_pairs = {r: set(zip(g["bkey"], g["dv"])) for r, g in self.ov.groupby("rule")}
        self.any_pairs = set().union(*self.rule_pairs.values()) if self.rule_pairs else set()
        universe = self.known | self.any_pairs | self.base_pairs
        self.n_unflag_any = len(universe - self.any_pairs)
        self.h_unflag_any = len((universe - self.any_pairs) & self.pos)
        self.n_unflag_bl = len(universe - self.base_pairs)
        self.h_unflag_bl = len((universe - self.base_pairs) & self.pos)
        self.universe = universe

    def rule_stats(self):
        return {r: (len(self.rule_pairs.get(r, set()) & self.pos), len(self.rule_pairs.get(r, set()))) for r in RULE_KEYS}

    def base_stats(self):
        return len(self.base_pairs & self.pos), len(self.base_pairs)


def learned(runs, C):
    """Weights from shadow runs whose outcome month closed before C."""
    closed = [r for r in runs if r.closes <= C]
    w = {}
    for k in RULE_KEYS:
        h = sum(r.rule_stats()[k][0] for r in closed)
        f = sum(r.rule_stats()[k][1] for r in closed)
        w[k] = {"weight": round(smooth(h, f), 4), "hits": h, "flags": f}
    bh = sum(r.base_stats()[0] for r in closed)
    bf = sum(r.base_stats()[1] for r in closed)
    b = smooth(bh, bf)
    for k in RULE_KEYS:
        w[k]["on"] = bool(w[k]["weight"] >= b)
    u_dd = smooth(sum(r.h_unflag_any for r in closed), sum(r.n_unflag_any for r in closed))
    u_bl = smooth(sum(r.h_unflag_bl for r in closed), sum(r.n_unflag_bl for r in closed))
    return w, b, {"baseline_hits": bh, "baseline_flags": bf, "closed_months": len(closed), "u_dd": u_dd, "u_bl": u_bl}


def score_pairs(ov, weights, static=False):
    """Pair score = sum of the weights of the rules that fired on it (capped at 0.95)."""
    rows = []
    for (b, dv), g in ov.groupby(["bkey", "dv"]):
        rs = sorted(set(g["rule"]))
        if not static:
            rs = [r for r in rs if weights[r]["on"]]
        if not rs:
            continue
        terms = {r: (STATIC_W if static else weights[r]["weight"]) for r in rs}
        rows.append((b, dv, min(0.95, sum(terms.values())), len(rs), g["ev_date"].max(), terms))
    s = pd.DataFrame(rows, columns=["bkey", "dv", "p", "nrules", "last_ev", "terms"])
    return s.sort_values(["p", "nrules", "last_ev", "bkey"], ascending=[False, False, False, True]).reset_index(drop=True)


def pct(a, b):
    return None if b == 0 else round(100.0 * a / b, 1)


def frac(a, b):
    return None if b == 0 else round(a / b, 3)


def run_backtest(n, calls):
    months = pd.date_range(SHADOW_START, TEST_CUTOFFS[-1], freq="MS")
    runs = {C: Run(n, calls, C) for C in months}
    shadow = list(runs.values())
    monthly, hits, ks = [], [], [5, 10, 20, 50]
    pak = {k: {"dd": [], "bl": []} for k in ks}
    tot = dict(t=0, dd=0, bl=0, st=0, ddf=0, ddh=0, blf=0, blh=0, stf=0, sth=0, blb=0, blbh=0, ly=0, lyf=0, lyh=0, newt=0, newdd=0,
               new_flag=0, new_flag_hit=0, new_cand=0, new_cand_hit=0)
    brier_dd, brier_bl, weights_log = [], [], []

    for C in TEST_CUTOFFS:
        r = runs[C]
        w, b, info = learned(shadow, C)
        s = score_pairs(r.ov, w)
        st = score_pairs(r.ov, w, static=True)
        fl, stfl = set(zip(s["bkey"], s["dv"])), set(zip(st["bkey"], st["dv"]))
        tgt_pairs = list(zip(r.tgt["bkey"], r.tgt["dv"]))
        T = len(tgt_pairs)
        dd_hit = sum(p in fl for p in tgt_pairs)
        bl_hit = sum(p in r.base_pairs for p in tgt_pairs)
        st_hit = sum(p in stfl for p in tgt_pairs)
        matchable = sum(p in r.known for p in tgt_pairs)
        # same flag budget: the baseline's top-N pairs (most past calls, then most recent), N = Drawdown's flags
        bo = r.base.reset_index().sort_values(["k", "last", "bkey"], ascending=[False, False, True])
        bl_budget = set(list(zip(bo["bkey"], bo["dv"]))[:len(fl)])
        blb_hit = sum(p in bl_budget for p in tgt_pairs)
        # literal "same month last year" (+/- 1 month), for transparency
        ly = calls[(calls["d"] >= r.M0 - pd.DateOffset(months=13)) & (calls["d"] < r.M1 - pd.DateOffset(months=11))]
        ly_pairs = set(zip(ly["bkey"], ly["dv"]))
        ly_hit = sum(p in ly_pairs for p in tgt_pairs)
        newt = [p for p in tgt_pairs if p[0] is not None and p[1] is not None and p not in r.base_pairs]
        # precision@k
        for k in ks:
            top = list(zip(s["bkey"], s["dv"]))[:k]
            pak[k]["dd"].append(sum(p in r.pos for p in top) / k if len(top) >= k else None)
            topb = list(zip(bo["bkey"], bo["dv"]))[:k]
            pak[k]["bl"].append(sum(p in r.pos for p in topb) / k if len(topb) >= k else None)
        # Brier on the shared universe of known pairs
        pmap = dict(zip(zip(s["bkey"], s["dv"]), s["p"]))
        for p in r.universe | fl:
            y = 1.0 if p in r.pos else 0.0
            brier_dd.append((pmap.get(p, info["u_dd"]) - y) ** 2)
            brier_bl.append(((b if p in r.base_pairs else info["u_bl"]) - y) ** 2)
        # first-time pairs: flagged pairs with no earlier call vs candidate new pairs of known buyers
        newfl = [p for p in fl if p not in r.base_pairs]
        divs = sorted({d for _, d in r.known})
        cand = len(r.known_buyers) * len(divs) - len(r.base_pairs)
        cand_hit = len({p for p in r.pos if p not in r.base_pairs and p[0] in r.known_buyers})
        tot["new_flag"] += len(newfl); tot["new_flag_hit"] += sum(p in r.pos for p in newfl)
        tot["new_cand"] += cand; tot["new_cand_hit"] += cand_hit
        tot["newt"] += len(newt); tot["newdd"] += sum(p in fl for p in newt)

        ddh, blh, sth = len(fl & r.pos), len(r.base_pairs & r.pos), len(stfl & r.pos)
        for key, v in dict(t=T, dd=dd_hit, bl=bl_hit, st=st_hit, ddf=len(fl), ddh=ddh, blf=len(r.base_pairs), blh=blh,
                           stf=len(stfl), sth=sth, blb=blb_hit, blbh=len(bl_budget & r.pos),
                           ly=ly_hit, lyf=len(ly_pairs), lyh=len(ly_pairs & r.pos)).items():
            tot[key] += v
        per_rule = {k: {"flags": len(r.rule_pairs.get(k, set())), "hits": len(r.rule_pairs.get(k, set()) & r.pos)} for k in RULE_KEYS}
        monthly.append({
            "month": r.M0.strftime("%b %Y"), "cutoff": f"{C.day} {C.strftime('%b %Y')}",
            "drawdown_pct": pct(dd_hit, T), "baseline_pct": pct(bl_hit, T),
            "tenders": T, "matchable_pct": pct(matchable, T),
            "drawdown_flags": len(fl), "drawdown_precision": frac(ddh, len(fl)),
            "baseline_flags": len(r.base_pairs), "baseline_precision": frac(blh, len(r.base_pairs)),
            "baseline_same_budget_pct": pct(blb_hit, T), "baseline_same_budget_precision": frac(len(bl_budget & r.pos), len(bl_budget)),
            "same_month_last_year_pct": pct(ly_hit, T), "same_month_last_year_flags": len(ly_pairs),
            "static_pct": pct(st_hit, T), "static_flags": len(stfl), "static_precision": frac(sth, len(stfl)),
            "rules_on": [k for k in RULE_KEYS if w[k]["on"]],
            "per_rule": per_rule,
        })
        weights_log.append({"cutoff": C.strftime("%Y-%m-%d"), "closed_months_used": info["closed_months"],
                            "baseline_hit_rate": round(b, 4),
                            "rules": {k: w[k] for k in RULE_KEYS}})
        # keep hit details for case studies
        for (bk, dv), g in r.ov.groupby(["bkey", "dv"]):
            if (bk, dv) not in fl:
                continue
            sc = pmap[(bk, dv)]
            if (bk, dv) in r.pos:
                tt = r.tgt[(r.tgt["bkey"] == bk) & (r.tgt["dv"] == dv)]
                hits.append({"C": C, "bkey": bk, "dv": dv, "p": sc, "fires": g, "targets": tt})
            else:
                hits.append({"C": C, "bkey": bk, "dv": dv, "p": sc, "fires": g, "targets": None})

    mean = lambda xs: None if not xs or any(x is None for x in xs) else round(float(np.mean(xs)), 3)
    bs_dd, bs_bl = float(np.mean(brier_dd)), float(np.mean(brier_bl))
    final_w, final_b, final_info = learned(shadow, pd.Timestamp("2026-11-27"))
    result = {
        "monthly": monthly,
        "totals": tot,
        "precision_at_k": [{"k": k, "baseline": mean(pak[k]["bl"]), "drawdown": mean(pak[k]["dd"])} for k in ks],
        "brier": {"drawdown": round(bs_dd, 5), "baseline": round(bs_bl, 5), "skill": round(1 - bs_dd / bs_bl, 3)},
        "weights_log": weights_log,
        "final_weights": final_w, "final_baseline_rate": final_b, "final_info": final_info,
        "hits": hits,
        "shadow_runs": {C.strftime("%Y-%m-%d"): {"rules": runs[C].rule_stats(), "baseline": runs[C].base_stats()} for C in months},
    }
    return result
