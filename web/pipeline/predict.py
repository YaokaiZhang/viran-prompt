"""Drawdown's forecasting model: chance that a (buyer, CPV division) pair publishes a call in a given month.

Unit: (bkey, CPV division) pair at a cut-off C. Universe: pairs with any notice in the 5 years before C.
Features use only notices published before C. Labels come from the complete TED record of the dataset's
buyers (TED archive 2017-2025 + TED 2026), never from dataset-only notices: the dataset holds a few percent
of its buyers' real calls, so dataset labels would turn most true flags into "misses".

Model: standardised logistic regression on 17 features, stored as plain numbers (mu, sd, coef, intercept) so
anyone can recompute a score by hand. One model per lead (months between the cut-off and the target month);
the walk-forward test measures lead 3 (the scored month starts 3 months after the cut-off).
"""
import multiprocessing as mp
import os

import numpy as np
import pandas as pd
from sklearn.isotonic import IsotonicRegression
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import average_precision_score

import buyer_canon
from load import CPV_DIVISIONS, tender_calls
from rules import RULE_KEYS, fires_at, overlapping

D = pd.Timedelta
KEY = ["bkey", "dv"]
LEAD = 3
UNIVERSE_YEARS = 5
WORKERS = int(os.environ.get("WORKERS", "3"))
FIT_SAMPLE = 600_000  # training rows are sampled to this size (fixed seed) for speed

# (key, plain label). Order = order in model.json.
FEATURES = [
    ("k_all", "Calls by this buyer in this division, all time (log)"),
    ("k12", "Calls in this division, last 12 months (log)"),
    ("k24", "Calls in this division, last 24 months (log)"),
    ("b_k12", "Buyer's calls in any division, last 12 months (log)"),
    ("b_kall", "Buyer's calls in any division, all time (log)"),
    ("cd_k12", "Calls in this country and division, last 12 months (log)"),
    ("recent", "Recency of the last call in this division (exp(-days/365))"),
    ("b_share", "Share of the buyer's calls that fall in this division"),
    ("pin_open", "Planned-purchase notice 15-315 days old, not yet followed by a call"),
    ("canc_open", "Cancelled procedure 0-195 days old, not relaunched"),
    ("pin_n12", "Planned-purchase notices, last 12 months (log)"),
    ("end_inwin", "Contracts ending 30 days before to 270 days after the target month (log)"),
    ("cad_near", "Target month close to last call + usual gap (exp(-|days|/60))"),
    ("lag12", "Calls in the same month 1 year earlier (log)"),
    ("lag24", "Calls in the same month 2 years earlier (log)"),
    ("lag36", "Calls in the same month 3 years earlier (log)"),
    ("same_moy_rate", "Share of past years with a call in the target calendar month"),
]
FEATS = [k for k, _ in FEATURES]
FEAT_LABEL = dict(FEATURES)
BASE_F = ["k_all", "k12", "k24", "b_k12", "b_kall", "cd_k12", "recent", "b_share"]
SIG_F = ["pin_open", "canc_open", "pin_n12", "end_inwin", "cad_near"]
SEAS_F = ["lag12", "lag24", "lag36", "same_moy_rate"]
LOG_F = ["k_all", "k12", "k24", "b_k12", "b_kall", "lag12", "lag24", "lag36", "pin_n12", "end_inwin", "cd_k12"]
assert sorted(BASE_F + SIG_F + SEAS_F) == sorted(FEATS) and len(FEATS) == 17

# Polish annual procurement plans (fetch_pl_plans.py -> plan_items.parquet). Only plan versions published before the
# cut-off are used; the plan year is the scored month's year. Buyers without a known plan get 0 everywhere.
PLAN_FEATURES = [
    ("in_plan", "Division is in the buyer's published procurement plan for that year, above EU thresholds (PL)"),
    ("in_plan_low", "Division is only in the plan's below-EU-threshold part (PL)"),
    ("plan_q", "A planned above-EU item in this division is due in the scored month's quarter/period (PL)"),
    ("plan_val", "Planned value of above-EU items in this division (log PLN thousands, PL)"),
    ("buyer_has_plan", "Buyer has a published procurement plan for that year (PL)"),
]
PLAN_F = [k for k, _ in PLAN_FEATURES]
FEAT_LABEL.update(dict(PLAN_FEATURES))

TIERS = [("likely", 0.5), ("watch", 0.2)]


def _obj(df, cols):
    for c in cols:
        if c in df.columns:
            df[c] = df[c].astype(object)
    return df


# ------------------------------------------------------------------ data
def load_plans(path=None):
    """plan_items.parquet (fetch_pl_plans.py) or None. Keeps what the features and reasons need."""
    path = path or os.environ.get("PL_PLANS", os.path.join(
        "/tmp/claude-0/-home-user-viran-prompt/cb198116-8bec-5130-afbb-4f1607772e2c/scratchpad", "pl_cache", "plan_items.parquet"))
    if not os.path.exists(path):
        return None
    it = pd.read_parquet(path, columns=["plan_no", "version", "pub_date", "year", "bkey", "match", "sect", "subject", "value_pln",
                                        "month_from", "month_to", "update", "dv1"])
    it = it[it["bkey"].notna() & it["pub_date"].notna() & it["year"].notna() & it["dv1"].notna()].copy()
    it["year"] = it["year"].astype(int)
    it["pub_date"] = pd.to_datetime(it["pub_date"]).astype("datetime64[us]")
    it["value_pln"] = pd.to_numeric(it["value_pln"], errors="coerce")
    it = it[it["update"].fillna("") != "removed"]
    if os.environ.get("PL_DEPT", "0") != "1" and "match" in it.columns:  # plans of a buyer's units (LLM "department")
        it = it[it["match"].fillna("") != "llm_depa"]
    it = it.drop(columns=["update", "match"])
    it["bkey"] = buyer_canon.canon(it["bkey"])
    for c in ("plan_no", "bkey", "sect", "dv1"):
        it[c] = it[c].astype(object)
    return it.reset_index(drop=True)


def plans_at(plans, C):
    """Items of each plan's latest version published before C."""
    v = plans[plans["pub_date"] < C]
    if not len(v):
        return v
    last = v.groupby("plan_no")["version"].transform("max")
    return v[v["version"] == last]


def plan_block(plans, C, idx, M0):
    """Plan features for pairs idx (MultiIndex bkey, dv) at cut-off C for the month starting M0."""
    out = pd.DataFrame(0.0, index=idx, columns=PLAN_F)
    if plans is None:
        return out
    v = plans_at(plans, C)
    v = v[v["year"] == M0.year]
    if not len(v):
        return out
    hb = set(v["bkey"])
    out["buyer_has_plan"] = idx.get_level_values(0).isin(hb).astype(float)
    hi = v[v["sect"] == "aboveEU"]
    lo = v[v["sect"] != "aboveEU"]
    s_hi = set(zip(hi["bkey"], hi["dv1"]))
    s_lo = set(zip(lo["bkey"], lo["dv1"]))
    keys = list(idx)
    out["in_plan"] = np.fromiter((k in s_hi for k in keys), float, len(keys))
    out["in_plan_low"] = np.fromiter((k in s_lo and k not in s_hi for k in keys), float, len(keys))
    mo = M0.month
    q = hi[(hi["month_from"] <= mo) & (hi["month_to"] >= mo)]
    s_q = set(zip(q["bkey"], q["dv1"]))
    out["plan_q"] = np.fromiter((k in s_q for k in keys), float, len(keys))
    val = hi.groupby(["bkey", "dv1"])["value_pln"].sum()
    val.index = val.index.set_names(["bkey", "dv"])
    out["plan_val"] = np.log1p(val.reindex(idx).fillna(0).to_numpy() / 1000.0)
    return out


def planned_pairs(plans, C, years, known):
    """(bkey, dv) of above-EU planned items visible at C for the given plan years, for buyers in `known`."""
    if plans is None:
        return pd.MultiIndex.from_tuples([], names=KEY)
    v = plans_at(plans, C)
    v = v[v["year"].isin(years) & (v["sect"] == "aboveEU") & v["bkey"].isin(known)]
    return pd.MultiIndex.from_frame(v[["bkey", "dv1"]].drop_duplicates().rename(columns={"dv1": "dv"}).astype(object))


def prep(n, plans=None):
    """Tables the features need: calls (first call notice per tender), PINs, cancellations, contract ends,
    any-notice table. `n` is the complete record (TED archive + TED 2026 [+ dataset TED rows])."""
    n = n[n["bkey"].notna() & n["dv"].notna()].copy()
    n["dv"] = n["dv"].astype(str)
    n = _obj(n, ["bkey", "dv", "grp", "n2", "ref", "tid"])
    calls = tender_calls(n).sort_values(["bkey", "dv", "d"]).reset_index(drop=True)
    calls["gap"] = calls.groupby(KEY)["d"].diff().dt.days
    calls["cc"] = calls["bkey"].str[:2]
    calls = _obj(calls, ["bkey", "dv", "cc", "ref", "tid"])
    pins = n.loc[n["pin"], ["bkey", "dv", "d", "ref"]]
    canc = n.loc[n["t"] == "cancellation", ["bkey", "dv", "d", "ref"]]
    ends = n.loc[n["end"].notna() & n["t"].isin(["award", "competition", "modification"]),
                 ["tid", "bkey", "dv", "d", "end", "ref"]].sort_values(["d", "ref"])
    anyn = n[["bkey", "dv", "d"]]
    if plans is not None:
        plans = plans[plans["bkey"].isin(set(n["bkey"]))]
    return dict(n=n, calls=calls, pins=pins, canc=canc, ends=ends, anyn=anyn, plans=plans,
                buyers=set(n["bkey"].unique()))


def _between(df, lo, hi):
    return df[(df["d"] >= lo) & (df["d"] < hi)]


def labels(P, C, months=1, lead=LEAD, index=None):
    """1 if the pair published a call in [C+lead, C+lead+months), from P['calls'] (the complete TED record)."""
    M0 = pd.Timestamp(C) + pd.DateOffset(months=lead)
    tg = _between(P["calls"], M0, M0 + pd.DateOffset(months=months))
    s = tg.groupby(KEY).size()
    if index is None:
        return s.gt(0).astype(np.int8)
    return s.reindex(index).fillna(0).gt(0).astype(np.int8)


def pair_features(P, C, leads=(LEAD,), label_end=None, sample=None, seed=0, raw=False):
    """Feature rows for every pair in the universe at cut-off C, one block per lead.

    label_end: first day NOT covered by the complete record; labels whose window ends after it are -1 (unknown).
    Returns (rows, stats) — rows: bkey, dv, C, lead, the 17 features, y1, y3 (+ raw counts for segments)."""
    C = pd.Timestamp(C)
    an = P["anyn"]
    av = an[(an["d"] < C) & (an["d"] >= C - pd.DateOffset(years=UNIVERSE_YEARS))]
    U = av.groupby(KEY)["d"].min().rename("first_seen")
    plans = P.get("plans")
    ext = planned_pairs(plans, C, {(C + pd.DateOffset(months=L)).year for L in leads}, P.get("buyers", set())).difference(U.index)
    if len(ext):  # planned pairs with no notice in 5 years join the universe (all history features 0)
        U = U.reindex(U.index.append(ext))
        U.index = U.index.set_names(KEY)
    idx = U.index
    is_ext = idx.isin(ext) if len(ext) else np.zeros(len(idx), bool)
    b = pd.DataFrame(index=idx)
    cv = P["calls"][P["calls"]["d"] < C]
    g = cv.groupby(KEY)
    b["k_all"] = g.size()
    for yrs in (1, 2, 3):
        b[f"k{12 * yrs}"] = cv[cv["d"] >= C - pd.DateOffset(years=yrs)].groupby(KEY).size()
    last = g["d"].max().reindex(idx)
    b["since_last"] = (C - last).dt.days
    med = cv[cv["gap"] >= 30].groupby(KEY)["gap"].median().reindex(idx)
    bk = idx.get_level_values(0)
    b["b_kall"] = cv.groupby("bkey").size().reindex(bk).to_numpy()
    b["b_k12"] = cv[cv["d"] >= C - D(days=365)].groupby("bkey").size().reindex(bk).to_numpy()
    cdk = cv[cv["d"] >= C - D(days=365)].groupby(["cc", "dv"]).size()
    b["cd_k12"] = cdk.reindex(pd.MultiIndex.from_arrays([bk.str[:2], idx.get_level_values(1)])).to_numpy()
    cnt = ["k_all", "k12", "k24", "k36", "b_kall", "b_k12", "cd_k12"]
    b[cnt] = b[cnt].fillna(0)
    b["b_share"] = (b["k_all"] / b["b_kall"].replace(0, np.nan)).fillna(0)
    sig = {}
    for nm, T in (("pin", P["pins"]), ("canc", P["canc"])):
        tv = T[T["d"] < C]
        lt = tv.groupby(KEY)["d"].max().reindex(idx)
        sig[nm] = lt.where(lt.notna() & (last.isna() | (last < lt)))  # open: not yet followed by a call
        if nm == "pin":
            b["pin_n12"] = tv[tv["d"] >= C - D(days=365)].groupby(KEY).size().reindex(idx).fillna(0)
    ev = P["ends"][P["ends"]["d"] < C].drop_duplicates("tid", keep="last")  # latest visible end per tender
    yrs_hist = ((C - U).dt.days / 365.25).clip(lower=1).fillna(1)
    cv5 = cv[cv["d"] >= C - pd.DateOffset(years=UNIVERSE_YEARS)]  # same window as yrs_hist, so the rate is a share
    cvm = cv5.assign(moy=cv5["d"].dt.month, yr=cv5["d"].dt.year)

    out, stats = [], []
    rng = np.random.default_rng(seed + int(C.strftime("%Y%m")))
    for L in leads:
        M0 = C + pd.DateOffset(months=L)
        M1 = M0 + pd.DateOffset(months=1)
        Mm = M0 + D(days=15)
        f = pd.DataFrame(index=idx)
        for k in ("k_all", "k12", "k24", "b_k12", "b_kall", "cd_k12", "pin_n12"):
            f[k] = np.log1p(b[k].to_numpy())
        f["recent"] = np.exp(-b["since_last"].fillna(5000).to_numpy() / 365)
        f["b_share"] = b["b_share"].to_numpy()
        po = (Mm - sig["pin"]).dt.days
        f["pin_open"] = po.between(15, 315).astype(float).to_numpy()
        co = (Mm - sig["canc"]).dt.days
        f["canc_open"] = co.between(0, 195).astype(float).to_numpy()
        rel = (ev["end"] - Mm).dt.days
        f["end_inwin"] = np.log1p(ev[(rel >= -30) & (rel <= 270)].groupby(KEY).size().reindex(idx).fillna(0).to_numpy())
        nxt = last + pd.to_timedelta(med, unit="D")
        f["cad_near"] = np.exp(-((nxt - Mm).dt.days.abs().fillna(5000)).to_numpy() / 60)
        for lag in (12, 24, 36):
            s = _between(cv, M0 - pd.DateOffset(months=lag), M1 - pd.DateOffset(months=lag)).groupby(KEY).size()
            f[f"lag{lag}"] = np.log1p(s.reindex(idx).fillna(0).to_numpy())
        sm = cvm[cvm["moy"] == M0.month].drop_duplicates(KEY + ["yr"]).groupby(KEY).size().reindex(idx).fillna(0)
        f["same_moy_rate"] = (sm / yrs_hist).to_numpy()
        f = f[FEATS].astype(np.float32)
        f[PLAN_F] = plan_block(plans, C, idx, M0).to_numpy(np.float32)
        f["ext"] = is_ext.astype(np.int8)
        for m, col in ((1, "y1"), (3, "y3")):
            known = label_end is None or M0 + pd.DateOffset(months=m) <= label_end
            f[col] = labels(P, C, months=m, lead=L, index=idx).to_numpy() if known else np.int8(-1)
        f["k36"] = b["k36"].to_numpy().astype(np.int32)
        f["k12_raw"] = b["k12"].to_numpy().astype(np.int32)
        f["k_all_raw"] = b["k_all"].to_numpy().astype(np.int32)
        tg = _between(P["calls"], M0, M1)
        tg_pairs = tg[KEY].drop_duplicates()
        stats.append(dict(C=C, lead=L, pairs=len(f), tgt_pairs=len(tg_pairs),
                          pos_in_universe=int((f["y1"] == 1).sum()), tgt_calls=len(tg)))
        f = f.reset_index()
        f["C"], f["lead"] = C, np.int8(L)
        if sample and len(f) > sample:
            f = f.iloc[np.sort(rng.choice(len(f), sample, replace=False))]
        out.append(f)
    rows = pd.concat(out, ignore_index=True)
    if raw:
        return rows, stats, b.assign(last=last, med_gap=med, pin_open_date=sig["pin"], canc_open_date=sig["canc"])
    return rows, stats


# ------------------------------------------------------------------ parallel helpers (fork shares P)
_G = {}


def _job_rows(a):
    C, leads, label_end, sample = a
    return pair_features(_G["P"], C, leads, label_end, sample)


def _job_rules(C):
    return rule_flags(_G["P"], C)


def _pool_map(fn, P, items):
    _G["P"] = P
    if WORKERS <= 1 or len(items) <= 1:
        return [fn(x) for x in items]
    with mp.get_context("fork").Pool(min(WORKERS, len(items))) as pool:
        return pool.map(fn, items, chunksize=1)


def build_rows(P, cutoffs, leads=(LEAD,), label_end=None, sample=None):
    """cutoffs: list of dates (all with `leads`) or list of (date, leads) pairs."""
    items = [(pd.Timestamp(c[0]), tuple(c[1]), label_end, sample) if isinstance(c, tuple) else (pd.Timestamp(c), tuple(leads), label_end, sample)
             for c in cutoffs]
    res = _pool_map(_job_rows, P, items)
    rows = pd.concat([r for r, _ in res], ignore_index=True)
    rows["bkey"] = rows["bkey"].astype("category")
    rows["dv"] = rows["dv"].astype("category")
    stats = pd.DataFrame([s for _, st in res for s in st])
    return rows, stats


# ------------------------------------------------------------------ the current rules, scored on the same data
def rule_flags(P, C):
    """rules.py at cut-off C on the complete record: which pairs each rule flags for the month C+3."""
    C = pd.Timestamp(C)
    M0 = C + pd.DateOffset(months=LEAD)
    M1 = M0 + pd.DateOffset(months=1)
    fires = fires_at(P["n"], P["calls"], C)
    ov = overlapping(fires, M0, M1)
    pos = set(map(tuple, _between(P["calls"], M0, M1)[KEY].drop_duplicates().to_numpy()))
    flags, stat = {}, {}
    for r, gr in ov.groupby("rule"):
        pr = set(zip(gr["bkey"], gr["dv"]))
        flags[r] = pr
        stat[r] = (len(pr & pos), len(pr))
    vc = P["calls"][P["calls"]["d"] < C]
    base = set(zip(vc["bkey"], vc["dv"]))
    return C, flags, {r: stat.get(r, (0, 0)) for r in RULE_KEYS}, (len(base & pos), len(base))


def add_rule_columns(rows, runs):
    """runs: list of rule_flags() results. Adds r_<RULE> 0/1 columns to lead-3 rows of those cut-offs."""
    for r in RULE_KEYS:
        rows[f"r_{r}"] = np.int8(0)
    for C, flags, _, _ in runs:
        m = (rows["C"] == C) & (rows["lead"] == LEAD)
        sub = rows.loc[m, KEY]
        keys = list(zip(sub["bkey"], sub["dv"]))
        for r, pr in flags.items():
            rows.loc[m, f"r_{r}"] = np.fromiter((k in pr for k in keys), dtype=np.int8, count=len(keys))
    return rows


def rules_score(train_runs, train_rows, te):
    """The current method: score = sum of learned rule weights (Beta(1,9)-smoothed hit rate on closed months),
    capped at 0.95; a rule is off when its weight is below the repeat-buyer hit rate; unflagged pairs get the
    learned rate of unflagged pairs. Same as backtest.py, on the complete record."""
    w = {}
    for r in RULE_KEYS:
        h = sum(x[2][r][0] for x in train_runs)
        f = sum(x[2][r][1] for x in train_runs)
        w[r] = (h + 1) / (f + 10)
    bh, bf = sum(x[3][0] for x in train_runs), sum(x[3][1] for x in train_runs)
    base = (bh + 1) / (bf + 10)
    on = [r for r in RULE_KEYS if w[r] >= base]

    def flagged(d):
        m = np.zeros(len(d), bool)
        for r in on:
            m |= d[f"r_{r}"].to_numpy() == 1
        return m

    fl_tr = flagged(train_rows)
    u = ((train_rows["y1"].to_numpy()[~fl_tr] == 1).sum() + 1) / ((~fl_tr).sum() + 10)
    s = np.zeros(len(te))
    for r in on:
        s += w[r] * (te[f"r_{r}"].to_numpy() == 1)
    return np.where(flagged(te), np.minimum(0.95, s), u), {r: round(w[r], 4) for r in RULE_KEYS}, on


# ------------------------------------------------------------------ model
MODEL_F = list(FEATS)  # features of the scored model; modelrun adds PLAN_F when the plan backtest says they help


def fit(rows, feats=None, y="y1", sample=FIT_SAMPLE, seed=0, C_reg=1.0):
    """Standardised logistic regression. Returns a plain dict (JSON-able)."""
    feats = list(feats or MODEL_F)
    tr = rows[rows[y] >= 0]
    if sample and len(tr) > sample:
        tr = tr.sample(n=sample, random_state=seed)
    X = tr[feats].to_numpy(dtype=np.float64)
    mu, sd = X.mean(0), X.std(0)
    sd[sd == 0] = 1
    m = LogisticRegression(C=C_reg, max_iter=1000).fit((X - mu) / sd, tr[y].to_numpy())
    return {"features": list(feats), "mu": mu.round(6).tolist(), "sd": sd.round(6).tolist(),
            "coef": m.coef_[0].round(6).tolist(), "intercept": round(float(m.intercept_[0]), 6),
            "n_train": int(len(tr)), "base_rate": round(float(tr[y].mean()), 5), "label": y}


def logit_z(model, X):
    Z = (X[model["features"]].to_numpy(dtype=np.float64) - np.array(model["mu"])) / np.array(model["sd"])
    return Z


def predict(model, X):
    z = logit_z(model, X) @ np.array(model["coef"]) + model["intercept"]
    return 1 / (1 + np.exp(-z))


def iso(train_score, train_y):
    return IsotonicRegression(out_of_bounds="clip", y_min=1e-4, y_max=0.999).fit(train_score, train_y).predict


# ------------------------------------------------------------------ explanations
GROUPS = {"pair": ["k_all", "k12", "k24", "recent"], "buyer": ["b_k12", "b_kall"], "market": ["cd_k12"], "share": ["b_share"],
          "pin": ["pin_open", "pin_n12"], "canc": ["canc_open"], "end": ["end_inwin"], "cad": ["cad_near"],
          "season": ["lag12", "lag24", "lag36", "same_moy_rate"], "plan": PLAN_F}
GROUP_OF = {f: g for g, fs in GROUPS.items() for f in fs}
PLAN_URL = "https://ezamowienia.gov.pl/mo-client-board/bzp/tender-details/{}"


def plan_fact(plans, k, C, M0):
    """The buyer's planned item for pair k in M0's year, from plan versions published before C (or None).
    Returns text, the plan notice (number of the version used, publication date, URL)."""
    if plans is None:
        return None
    v = plans_at(plans[plans["bkey"] == k[0]], C)
    v = v[(v["year"] == M0.year) & (v["dv1"] == k[1])]
    if not len(v):
        return None
    v = v.assign(hi=(v["sect"] == "aboveEU").astype(int),
                 inq=((v["month_from"] <= M0.month) & (v["month_to"] >= M0.month)).astype(int))
    it = v.sort_values(["hi", "inq", "value_pln"], ascending=False, na_position="last").iloc[0]
    subj = " ".join(str(it["subject"]).split())
    subj = subj if len(subj) <= 80 else subj[:79].rsplit(" ", 1)[0] + "…"
    when = ""
    if pd.notna(it["month_from"]):
        a, b = int(it["month_from"]), int(it["month_to"])
        if a % 3 == 1 and b == a + 2:
            when = f", planned Q{(a + 2) // 3}"
        elif a % 3 == 1 and b % 3 == 0 and b > a:
            when = f", planned Q{(a + 2) // 3}-Q{b // 3}"
        elif a == b:
            when = f", planned {MON[a - 1]}"
        else:
            when = f", planned {MON[a - 1]}-{MON[b - 1]}"
    val = ""
    if pd.notna(it["value_pln"]) and it["value_pln"] >= 1000:
        x = float(it["value_pln"])
        val = f", ~PLN {x / 1e6:.1f}m" if x >= 1e6 else f", ~PLN {x / 1e3:.0f}k"
    more = f" (+{len(v) - 1} more item{'s' if len(v) > 2 else ''})" if len(v) > 1 else ""
    num = f"{it['plan_no']}/{int(it['version']):02d}/P"
    return {"text": f"In the buyer's {M0.year} procurement plan: {subj}{when}{val}{more}",
            "notice": num, "date": pd.Timestamp(it["pub_date"]).strftime("%Y-%m-%d"),
            "url": PLAN_URL.format(num.replace("/", "%2F").replace(" ", "%20")), "subject": subj}


MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]


def fdate(d):
    d = pd.Timestamp(d)
    return f"{d.day} {MON[d.month - 1]} {d.year}"


def fmonth(d):
    d = pd.Timestamp(d)
    return f"{MON[d.month - 1]} {d.year}"


def _and(xs):
    xs = [str(x) for x in xs]
    return xs[0] if len(xs) == 1 else ", ".join(xs[:-1]) + " and " + xs[-1]


class Lookup:
    """Per-pair access to the record, for evidence. Built once, used for a few hundred pairs."""

    def __init__(self, P):
        self.P = P
        self.c = P["calls"].set_index(KEY).sort_index()
        self.pins = P["pins"].set_index(KEY).sort_index()
        self.canc = P["canc"].set_index(KEY).sort_index()
        self.ends = P["ends"].set_index(KEY).sort_index()
        self.ccdv = P["calls"].groupby(["cc", "dv"])

    @staticmethod
    def _get(df, k, C):
        try:
            s = df.loc[[k]]
        except KeyError:
            return df.iloc[0:0]
        return s[s["d"] < C]


def explain(model, row, lk, C, lead, top=3):
    """Top reasons for one pair, ranked by coef x standardised value (summed within a reason group), as plain
    English with evidence refs. row: one feature row (Series with bkey, dv and the 17 features)."""
    z = logit_z(model, row.to_frame().T)[0]
    contrib = dict(zip(model["features"], z * np.array(model["coef"])))
    gsum = {}
    for f, v in contrib.items():
        gsum[GROUP_OF[f]] = gsum.get(GROUP_OF[f], 0.0) + v
    k = (row["bkey"], row["dv"])
    C = pd.Timestamp(C)
    M0 = C + pd.DateOffset(months=lead)
    Mm = M0 + D(days=15)
    calls = lk._get(lk.c, k, C).sort_values("d")
    out = []
    for gname, w in sorted(gsum.items(), key=lambda x: -x[1]):
        if w <= 0.05 or len(out) >= top:
            break
        text, refs = None, []
        if gname == "pair" and len(calls):
            last = calls.iloc[-1]
            n24 = int((calls["d"] >= C - pd.DateOffset(years=2)).sum())
            n3 = int((calls["d"] >= C - pd.DateOffset(years=3)).sum())
            if n24 >= 2:
                text = f"Published {n24} calls in this division in 2 years (last {fdate(last['d'])})"
            elif n3 >= 2:
                text = f"Published {n3} calls in this division in 3 years (last {fdate(last['d'])})"
            else:
                text = f"Published {len(calls)} call{'s' if len(calls) > 1 else ''} in this division since {calls.iloc[0]['d'].year} (last {fdate(last['d'])})"
            refs = calls["ref"].tolist()[-2:]
        elif gname == "buyer":
            n12 = int(np.expm1(row["b_k12"]).round())
            if n12 > 0:
                text = f"Active buyer: {n12} calls across all divisions in the last 12 months"
        elif gname == "market":
            n12 = int(np.expm1(row["cd_k12"]).round())
            text = f"Busy market: {n12} calls in {CPV_DIVISIONS.get(k[1], 'CPV ' + k[1]).lower()} by tracked buyers in {k[0][:2]} in the last 12 months"
        elif gname == "share" and row["b_share"] > 0:
            text = f"This division is {round(100 * float(row['b_share']))}% of the buyer's calls"
        elif gname == "pin":
            p = lk._get(lk.pins, k, C).sort_values("d")
            if len(p):
                lp = p.iloc[-1]
                if row["pin_open"] > 0:
                    text = f"Planned-purchase notice of {fdate(lp['d'])} not yet followed by a call"
                else:
                    n12 = int((p["d"] >= C - D(days=365)).sum())
                    text = f"{n12} planned-purchase notice{'s' if n12 != 1 else ''} in the last 12 months (last {fdate(lp['d'])})"
                refs = [lp["ref"]]
        elif gname == "canc":
            x = lk._get(lk.canc, k, C).sort_values("d")
            if len(x):
                text = f"Cancelled a procedure on {fdate(x.iloc[-1]['d'])} and has not relaunched it"
                refs = [x.iloc[-1]["ref"]]
        elif gname == "end":
            e = lk._get(lk.ends, k, C).drop_duplicates("tid", keep="last")
            rel = (e["end"] - Mm).dt.days
            e = e[(rel >= -30) & (rel <= 270)].sort_values("end")
            if len(e):
                more = f" ({len(e)} contracts end in that span)" if len(e) > 1 else ""
                text = f"A contract ends {fmonth(e.iloc[0]['end'])}{more}"
                refs = [e.iloc[0]["ref"]]
        elif gname == "cad" and len(calls) >= 2:
            gaps = calls["gap"][calls["gap"] >= 30]
            if len(gaps):
                gap = int(gaps.median())
                due = calls.iloc[-1]["d"] + D(days=gap)
                text = f"Usually every {gap} days → due in {fmonth(due)}"
                refs = calls["ref"].tolist()[-2:]
        elif gname == "season" and len(calls):
            sm = calls[calls["d"].dt.month == M0.month]
            yrs = sorted(sm["d"].dt.year.unique().tolist())
            if yrs:
                text = f"Called in {MON[M0.month - 1]} in {_and(yrs[-3:])}"
                refs = sm["ref"].tolist()[-2:]
        elif gname == "plan" and row.get("in_plan", 0) + row.get("in_plan_low", 0) > 0:
            pf = plan_fact(lk.P.get("plans"), k, C, M0)
            if pf:
                out.append({"text": pf["text"], "weight": round(float(w), 2), "refs": [], "group": gname, "plan": pf})
                continue
        if text:
            out.append({"text": text, "weight": round(float(w), 2), "refs": refs, "group": gname})
    return out


# ------------------------------------------------------------------ metrics
def method_metrics(te, p, tgt_by_C, base_rate, ks=(20, 100, 500), budget=2000, budget_ok=True):
    """te: test rows (C, y1); p: scores; tgt_by_C: all target pairs per month (incl. pairs outside the universe)."""
    d = pd.DataFrame({"C": te["C"].to_numpy(), "y": te["y1"].to_numpy(), "p": p})
    ap, pk, hits_b = [], {k: [] for k in ks}, 0
    for C, g in d.groupby("C"):
        if g["y"].sum() == 0:
            continue
        ap.append(average_precision_score(g["y"], g["p"]))
        gs = g.sort_values("p", ascending=False, kind="stable")
        for k in ks:
            pk[k].append(gs["y"].iloc[:k].mean())
        hits_b += gs["y"].iloc[:budget].sum()
    allpos = sum(tgt_by_C[C] for C in d["C"].unique())
    bs = np.mean((d["p"] - d["y"]) ** 2)
    bb = np.mean((base_rate - d["y"]) ** 2)
    return {"ap": round(float(np.mean(ap)), 3), **{f"p_at_{k}": round(float(np.mean(v)), 3) for k, v in pk.items()},
            "recall_at_2000": round(float(hits_b / allpos), 3) if budget_ok else None,
            "brier_skill": round(float(1 - bs / bb), 3)}


def threshold_table(te, p, tgt_by_C, ths):
    d = pd.DataFrame({"C": te["C"].to_numpy(), "y": te["y1"].to_numpy(), "p": p})
    nC = d["C"].nunique()
    allpos = sum(tgt_by_C[C] for C in d["C"].unique())
    out = []
    for th in ths:
        fl = d["p"] >= th
        tp = int(d["y"][fl].sum())
        out.append({"threshold": th, "precision": round(tp / max(1, int(fl.sum())), 3), "recall": round(tp / allpos, 3),
                    "flags": round(fl.sum() / nC), "fp": round((fl.sum() - tp) / nC), "fn": round((allpos - tp) / nC)})
    return out


def calibration(y, p, bins=(0, .02, .05, .1, .2, .3, .5, .7, 1.0)):
    d = pd.DataFrame({"y": y, "p": p})
    d["bin"] = pd.cut(d["p"], bins, include_lowest=True)
    out = []
    for iv, g in d.groupby("bin", observed=True):
        out.append({"lo": float(iv.left if iv.left > 0 else 0), "hi": float(iv.right), "predicted": round(float(g["p"].mean()), 3),
                    "observed": round(float(g["y"].mean()), 3), "n": int(len(g))})
    return out


def seg_metrics(te, p, mask):
    d = pd.DataFrame({"C": te["C"].to_numpy(), "y": te["y1"].to_numpy(), "p": p})[np.asarray(mask)]
    ap, p100 = [], []
    for C, g in d.groupby("C"):
        if g["y"].sum() == 0:
            continue
        ap.append(average_precision_score(g["y"], g["p"]))
        p100.append(g.sort_values("p", ascending=False)["y"].iloc[:100].mean())
    return {"base_rate": round(float(d["y"].mean()), 4), "ap": round(float(np.mean(ap)), 3) if ap else None,
            "p_at_100": round(float(np.mean(p100)), 3) if p100 else None}


METHOD_LABEL = {"model": "Drawdown model (logistic regression)", "rules": "Current rules (PIN, relaunch, expiry, cadence; learned weights)",
                "calls_12m": "Calls in the last 12 months", "same_month_last_year": "Same month last year", "repeat_buyer": "Repeat buyer"}


def compare(rows, stats, tests, runs, train_from=None, tag=""):
    """Walk-forward over test cut-offs: every method fitted only on cut-offs whose outcome month closed before
    the test cut-off (C' <= C - 4 months). Returns per-method predictions on all test rows + fitted models."""
    tgt = dict(zip(stats.loc[stats["lead"] == LEAD, "C"], stats.loc[stats["lead"] == LEAD, "tgt_pairs"]))
    L3 = rows[rows["lead"] == LEAD]
    if train_from is not None:
        L3 = L3[L3["C"] >= train_from]
    run_by_C = {r[0]: r for r in runs}
    preds, models = [], {}
    for C in tests:
        C = pd.Timestamp(C)
        tr_all = L3[(L3["C"] <= C - pd.DateOffset(months=4)) & (L3["y1"] >= 0)]
        te = L3[L3["C"] == C]
        tr = tr_all.sample(n=min(len(tr_all), FIT_SAMPLE), random_state=0)  # same sample for every method
        m = fit(tr, sample=None)
        models[C] = m
        P_ = pd.DataFrame({"C": C, "bkey": te["bkey"].to_numpy(), "dv": te["dv"].to_numpy(), "y1": te["y1"].to_numpy(),
                           "k36": te["k36"].to_numpy(), "k12_raw": te["k12_raw"].to_numpy(), "k_all_raw": te["k_all_raw"].to_numpy()})
        P_["clim"] = tr_all["y1"].mean()
        P_["model"] = predict(m, te)
        P_["repeat_buyer"] = iso((tr["k_all_raw"] > 0).astype(float), tr["y1"])((te["k_all_raw"] > 0).astype(float))
        sly = lambda d: (d["lag12"] > 0) + 0.1 * (d["lag24"] > 0)
        P_["same_month_last_year"] = iso(sly(tr).astype(float), tr["y1"])(sly(te).astype(float))
        f12 = lambda d: d["k12_raw"] + 0.01 * d["k_all_raw"] + 0.001 * d["recent"]
        P_["calls_12m"] = iso(f12(tr), tr["y1"])(f12(te))
        tr_runs = [run_by_C[c] for c in run_by_C if c <= C - pd.DateOffset(months=4)]
        tr_rule_rows = tr_all[tr_all["C"].isin([r[0] for r in tr_runs])]
        P_["rules"], w, on = rules_score(tr_runs, tr_rule_rows, te)
        models[(C, "rules")] = {"weights": w, "on": on, "shadow_months": len(tr_runs)}
        preds.append(P_)
        print(f"  {tag} test {C.date()}: train rows {len(tr_all)} (fit on {len(tr)}), AP model "
              f"{average_precision_score(P_['y1'], P_['model']):.3f} rules {average_precision_score(P_['y1'], P_['rules']):.3f} "
              f"(rules on: {','.join(on) or '-'}; {len(tr_runs)} shadow months)", flush=True)
    return pd.concat(preds, ignore_index=True), models, tgt


def summarise(pr, tgt, budget_ok=True):
    methods = []
    for k in ["model", "rules", "calls_12m", "same_month_last_year", "repeat_buyer"]:
        methods.append({"key": k, "label": METHOD_LABEL[k], **method_metrics(pr, pr[k].to_numpy(), tgt, pr["clim"].to_numpy(), budget_ok=budget_ok)})
    return methods


def ablation(rows, stats, tests, block=5):
    """Feature sets compared walk-forward: tests in blocks of `block` months, each block fitted on cut-offs closed
    before its first month (refitting matters: contract-end data grows sharply once eForms arrive in late 2023)."""
    tgt = dict(zip(stats["C"], stats["tgt_pairs"]))
    L3 = rows[rows["lead"] == LEAD]
    tests = [pd.Timestamp(c) for c in tests]
    sets = [("counts", "Counts and recency only (8 features)", BASE_F),
            ("signals", "+ planned purchases, cancellations, contract ends, cadence (13)", BASE_F + SIG_F),
            ("seasonality", "+ same month in earlier years (all 17)", BASE_F + SIG_F + SEAS_F)]
    if (L3["buyer_has_plan"] > 0).any():
        sets.append(("plans", "+ Polish procurement plans (22)", BASE_F + SIG_F + SEAS_F + PLAN_F))
    preds = {k: [] for k, _, _ in sets}
    tes, clim = [], []
    for i in range(0, len(tests), block):
        blk = tests[i:i + block]
        tr = L3[(L3["C"] <= blk[0] - pd.DateOffset(months=4)) & (L3["y1"] >= 0)].sample(frac=1.0, random_state=0).iloc[:FIT_SAMPLE]
        te = L3[L3["C"].isin(blk)]
        tes.append(te)
        clim.append(np.full(len(te), tr["y1"].mean()))
        for key, _, fs in sets:
            preds[key].append(predict(fit(tr, feats=fs, sample=None), te))
    te = pd.concat(tes)
    spor = te["k36"].to_numpy() <= 3
    out = []
    for key, label, _ in sets:
        p = np.concatenate(preds[key])
        r = method_metrics(te, p, tgt, np.concatenate(clim))
        out.append({"key": key, "label": label, "ap": r["ap"], "ap_sporadic": seg_metrics(te, p, spor)["ap"], "p_at_100": r["p_at_100"]})
    return out


# ------------------------------------------------------------------ cold start
def cold_start(P, tests):
    """Known buyer, division it never touched in 5 years: score = item-item similarity of the division to the buyer's
    divisions x country popularity x log(1 + buyer's calls in 12 months). Measures whether such flags are worth sending."""
    calls, anyn = P["calls"], P["anyn"]
    divs = sorted(anyn["dv"].unique())
    di = {d: i for i, d in enumerate(divs)}
    ap, p500, pos_t, cand_t = [], [], 0, 0
    for C in tests:
        C = pd.Timestamp(C)
        M0 = C + pd.DateOffset(months=LEAD)
        av = anyn[(anyn["d"] < C) & (anyn["d"] >= C - pd.DateOffset(years=UNIVERSE_YEARS))]
        buyers = sorted(av["bkey"].unique())
        bi = {b: i for i, b in enumerate(buyers)}
        X = np.zeros((len(buyers), len(divs)), np.float32)
        pr = av[KEY].drop_duplicates()
        X[pr["bkey"].map(bi).to_numpy(), pr["dv"].map(di).to_numpy()] = 1
        co = X.T @ X
        nrm = np.sqrt(np.diag(co)) + 1e-9
        sim = co / nrm[:, None] / nrm[None, :]
        np.fill_diagonal(sim, 0)
        cf = (X @ sim) / (X.sum(1, keepdims=True) + 1)
        cc = np.array([b[:2] for b in buyers])
        pop = np.zeros_like(X)
        for c in np.unique(cc):
            pop[cc == c] = X[cc == c].mean(0)
        cv = calls[(calls["d"] < C) & (calls["d"] >= C - D(days=365))]
        bk12 = cv.groupby("bkey").size().reindex(buyers).fillna(0).to_numpy()
        bb, dd = np.nonzero(X == 0)
        tg = _between(calls, M0, M0 + pd.DateOffset(months=1))
        pos = set(zip(tg["bkey"], tg["dv"]))
        y = np.fromiter(((buyers[b], divs[d]) in pos for b, d in zip(bb, dd)), dtype=np.int8, count=len(bb))
        s = cf[bb, dd] * pop[bb, dd] * np.log1p(bk12[bb])
        ap.append(average_precision_score(y, s))
        p500.append(y[np.argsort(-s, kind="stable")[:500]].mean())
        pos_t += int(y.sum())
        cand_t += len(y)
    return {"p_at_500": round(float(np.mean(p500)), 3), "ap": round(float(np.mean(ap)), 4), "base_rate": round(pos_t / cand_t, 4)}


# ------------------------------------------------------------------ market volume
def market(P, complete_end, horizon_months, top=40):
    """Calls per country x division per month among tracked buyers. Forecast = trailing 12-month mean, 3 months ahead.
    Backtest: every month from Apr 2023 to the last complete month, forecast from data up to 3 months before."""
    c = P["calls"][P["calls"]["d"] < complete_end].copy()
    c["m"] = c["d"].dt.to_period("M").dt.to_timestamp()
    Y = c.groupby(["m", "cc", "dv"]).size().unstack(["cc", "dv"]).fillna(0)
    Y = Y[Y.index >= "2018-01-01"]
    Y = Y.loc[:, Y.sum() >= 50]
    Yc = Y.T.groupby(level=0).sum().T

    def wape(Y, seasonal=False):
        err = tot = 0.0
        for t in Y.index[Y.index >= "2023-04-01"]:
            h = Y[Y.index <= t - pd.DateOffset(months=3)]
            if len(h) < 36:
                continue
            f = h.iloc[-12:].mean()
            if seasonal:
                hh = h.iloc[-36:]
                ix = hh.groupby(hh.index.month).mean() / hh.mean().replace(0, np.nan)
                f = f * ix.loc[t.month].fillna(1)
            err += float((f - Y.loc[t]).abs().sum())
            tot += float(Y.loc[t].sum())
        return round(err / tot, 3)

    last12 = Y.iloc[-12:].mean()
    topk = last12.sort_values(ascending=False).head(top)
    fc = [{"country": cc, "division": dv, "label": CPV_DIVISIONS.get(dv, f"CPV {dv}"),
           "months": {m: round(float(v), 1) for m in horizon_months}} for (cc, dv), v in topk.items()]
    return {"wape_pair": wape(Y), "wape_country": wape(Yc), "wape_country_seasonal": wape(Yc, seasonal=True),
            "forecast": fc, "series": int(Y.shape[1]), "trailing_from": Y.index[-12].strftime("%Y-%m"),
            "trailing_to": Y.index[-1].strftime("%Y-%m")}


# ------------------------------------------------------------------ Polish procurement plans: with vs without
def plan_eval(rows, stats, tests, block=4, tag=""):
    """Walk-forward, blocks of `block` test months (each fitted on cut-offs closed before the block's first month, same
    training sample for both). Scores the same rows (universe incl. planned pairs) with FEATS and FEATS + PLAN_F, pooled,
    and a PL-only fit. Reports AP / P@20 / P@100 overall, for Polish pairs, Polish pairs not in the 5-year universe
    (planned pairs with no notice: cold start) and Polish pairs with no call yet."""
    tgt = dict(zip(stats.loc[stats["lead"] == LEAD, "C"], stats.loc[stats["lead"] == LEAD, "tgt_pairs"]))
    L3 = rows[rows["lead"] == LEAD]
    tests = [pd.Timestamp(c) for c in tests]
    out = {k: [] for k in ("base", "plans", "pl_base", "pl_plans")}
    tes, clim = [], []
    coefs = []
    for i in range(0, len(tests), block):
        blk = tests[i:i + block]
        tr_all = L3[(L3["C"] <= blk[0] - pd.DateOffset(months=4)) & (L3["y1"] >= 0)]
        tr = tr_all.sample(n=min(len(tr_all), FIT_SAMPLE), random_state=0)
        te = L3[L3["C"].isin(blk)]
        tes.append(te)
        clim.append(np.full(len(te), tr["y1"].mean()))
        mb, mp = fit(tr, feats=FEATS, sample=None), fit(tr, feats=FEATS + PLAN_F, sample=None)
        coefs.append({"block": str(blk[0].date()), **{f: round(c, 3) for f, c in zip(mp["features"], mp["coef"]) if f in PLAN_F}})
        out["base"].append(predict(mb, te))
        out["plans"].append(predict(mp, te))
        trp = tr_all[tr_all["bkey"].astype(str).str.startswith("PL|")]
        pb, pp = fit(trp, feats=FEATS, sample=None), fit(trp, feats=FEATS + PLAN_F, sample=None)
        ispl = te["bkey"].astype(str).str.startswith("PL|").to_numpy()
        for key, m in (("pl_base", pb), ("pl_plans", pp)):
            s = np.full(len(te), np.nan)
            s[ispl] = predict(m, te[ispl])
            out[key].append(s)
        print(f"  {tag} plans block {blk[0].date()}: plan coefs {coefs[-1]}", flush=True)
    te = pd.concat(tes)
    pred = {k: np.concatenate(v) for k, v in out.items()}
    ispl = te["bkey"].astype(str).str.startswith("PL|").to_numpy()
    segs = {"all": np.ones(len(te), bool), "pl": ispl, "pl_cold": ispl & (te["ext"].to_numpy() == 1),
            "pl_no_call": ispl & (te["k_all_raw"].to_numpy() == 0), "pl_in_plan": ispl & (te["in_plan"].to_numpy() > 0)}

    def seg(p, m):
        d = pd.DataFrame({"C": te["C"].to_numpy(), "y": te["y1"].to_numpy(), "p": p})[m]
        ap, p20, p100 = [], [], []
        for C, g in d.groupby("C"):
            if g["y"].sum() == 0:
                continue
            ap.append(average_precision_score(g["y"], g["p"]))
            gs = g.sort_values("p", ascending=False, kind="stable")
            p20.append(gs["y"].iloc[:20].mean())
            p100.append(gs["y"].iloc[:100].mean())
        return {"rows": int(m.sum()), "positives": int(d["y"].sum()), "base_rate": round(float(d["y"].mean()), 4) if len(d) else None,
                "ap": round(float(np.mean(ap)), 3) if ap else None, "p_at_20": round(float(np.mean(p20)), 3) if p20 else None,
                "p_at_100": round(float(np.mean(p100)), 3) if p100 else None}

    res = {}
    for sk, m in segs.items():
        res[sk] = {"base": seg(pred["base"], m), "plans": seg(pred["plans"], m)}
        if sk != "all":
            res[sk]["pl_only_base"] = seg(pred["pl_base"], m)
            res[sk]["pl_only_plans"] = seg(pred["pl_plans"], m)
    # in-plan hit rate vs not, PL pairs of buyers with a plan
    hp = ispl & (te["buyer_has_plan"].to_numpy() > 0)
    y = te["y1"].to_numpy()
    inp = te["in_plan"].to_numpy() > 0
    res["rates"] = {"pl_buyer_has_plan_rows": int(hp.sum()),
                    "rate_in_plan": round(float(y[hp & inp].mean()), 4) if (hp & inp).any() else None,
                    "rate_not_in_plan": round(float(y[hp & ~inp].mean()), 4) if (hp & ~inp).any() else None,
                    "rate_cold_in_plan": round(float(y[hp & inp & (te["ext"].to_numpy() == 1)].mean()), 4) if (hp & inp & (te["ext"].to_numpy() == 1)).any() else None}
    res["coefs"] = coefs
    res["months"] = [str(c.date()) for c in tests]
    return res
