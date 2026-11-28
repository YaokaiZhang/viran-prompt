"""The five Drawdown rules. Each is one line of logic over notices published before a cut-off.

Every rule returns "fires": one row per (buyer, CPV division) pair it flags, with the predicted
publication window [ws, we] and the notice refs that justify it (all published before the cut-off).
"""
import numpy as np
import pandas as pd

D = pd.Timedelta

RULES = [
    {"key": "PIN", "name": "Planned purchase (PIN)",
     "logic": "A prior information notice (planned purchase / market consultation) from buyer B in CPV division D, "
              "not yet followed by a call from B in D, predicts a call 30-300 days after the PIN.",
     "window": "PIN date + 30 d .. + 300 d"},
    {"key": "RELAUNCH", "name": "Cancelled, not relaunched",
     "logic": "A cancelled procedure of buyer B in division D, with no new call from B in D since, predicts a "
              "relaunch 14-180 days after the cancellation.",
     "window": "cancellation + 14 d .. + 180 d"},
    {"key": "EXPIRY", "name": "Contract runs out",
     "logic": "A contract of buyer B in division D whose end date is known (lot end, TED duration end, or award "
              "date + duration) predicts a re-tender from 270 days before to 30 days after the end.",
     "window": "contract end - 270 d .. + 30 d"},
    {"key": "CADENCE", "name": "Regular buyer",
     "logic": "Buyer B has published at least 2 calls in division D; the next call is expected at last call + "
              "median gap between its calls, +/- max(45 d, 25% of the gap).",
     "window": "last call + median gap +/- max(45 d, 25%)"},
    {"key": "NEIGHBOUR", "name": "Neighbours copy",
     "logic": "A buyer in NUTS2 region R published its first call in CPV group G (3 digits) in the last 180 days, "
              "after >=180 days of earlier activity; other buyers active in R in the last 365 days that never "
              "bought G are expected to follow within 18 months.",
     "window": "cut-off .. first call + 540 d"},
]
RULE_KEYS = [r["key"] for r in RULES]

COLS = ["bkey", "dv", "grp", "rule", "ws", "we", "ev_date", "refs", "value", "currency", "extra"]


def _df(rows):
    return pd.DataFrame(rows, columns=COLS)


def fires_at(n: pd.DataFrame, calls: pd.DataFrame, C: pd.Timestamp) -> pd.DataFrame:
    vis = n[(n["d"] < C) & n["bkey"].notna() & n["dv"].notna()]
    vc = calls[(calls["d"] < C) & calls["bkey"].notna() & calls["dv"].notna()]
    lastcall = vc.groupby(["bkey", "dv"])["d"].max().rename("lastcall").reset_index()
    out = []

    # PIN: planned purchase, not yet followed by a call from the same buyer + division
    p = vis[vis["pin"]].merge(lastcall, on=["bkey", "dv"], how="left")
    p = p[p["lastcall"].isna() | (p["lastcall"] < p["d"])]
    out.append(_df({
        "bkey": p["bkey"], "dv": p["dv"], "grp": p["grp"], "rule": "PIN",
        "ws": p["d"] + D(days=30), "we": p["d"] + D(days=300), "ev_date": p["d"],
        "refs": p["ref"].map(lambda r: [r]), "value": p["value"], "currency": p["currency"], "extra": None}))

    # RELAUNCH: cancelled and no call since
    x = vis[vis["t"] == "cancellation"].merge(lastcall, on=["bkey", "dv"], how="left")
    x = x[x["lastcall"].isna() | (x["lastcall"] <= x["d"])]
    out.append(_df({
        "bkey": x["bkey"], "dv": x["dv"], "grp": x["grp"], "rule": "RELAUNCH",
        "ws": x["d"] + D(days=14), "we": x["d"] + D(days=180), "ev_date": x["d"],
        "refs": x["ref"].map(lambda r: [r]), "value": x["value"], "currency": x["currency"], "extra": None}))

    # EXPIRY: latest known end date per tender
    e = vis[vis["end"].notna() & vis["t"].isin(["award", "competition", "modification"])]
    e = e.sort_values(["d", "ref"]).drop_duplicates("tid", keep="last")
    val = e["award_value"].where(e["award_value"].notna() & (e["award_value"] > 0), e["value"])
    out.append(_df({
        "bkey": e["bkey"], "dv": e["dv"], "grp": e["grp"], "rule": "EXPIRY",
        "ws": e["end"] - D(days=270), "we": e["end"] + D(days=30), "ev_date": e["d"],
        "refs": e["ref"].map(lambda r: [r]), "value": val, "currency": e["currency"].fillna("EUR"),
        "extra": [{"contract_end": en.strftime("%Y-%m-%d"), "renewal_max": (None if pd.isna(r) else int(r)),
                   "winners": w[:3]} for en, r, w in zip(e["end"], e["renewal_max"], e["winners"])]}))

    # CADENCE: >=2 calls, gaps >=30 d
    g = vc.sort_values(["bkey", "dv", "d"]).copy()
    g["gap"] = g.groupby(["bkey", "dv"])["d"].diff().dt.days
    agg = g.groupby(["bkey", "dv"]).agg(
        k=("tid", "size"), last=("d", "max"), grp=("grp", "last"),
        value=("value", "median"), currency=("currency", "last"))
    # vectorised (same result as per-group lambdas): median of gaps >= 30 d, refs of the last 3 calls
    agg["gap"] = g[g["gap"] >= 30].groupby(["bkey", "dv"])["gap"].median()
    agg["refs"] = g.groupby(["bkey", "dv"]).tail(3).groupby(["bkey", "dv"])["ref"].agg(list)
    agg = agg.reset_index()
    agg = agg[(agg["k"] >= 2) & agg["gap"].notna()]
    half = (agg["gap"] * 0.25).clip(lower=45)
    nxt = agg["last"] + pd.to_timedelta(agg["gap"], unit="D")
    out.append(_df({
        "bkey": agg["bkey"], "dv": agg["dv"], "grp": agg["grp"], "rule": "CADENCE",
        "ws": nxt - pd.to_timedelta(half, unit="D"), "we": nxt + pd.to_timedelta(half, unit="D"),
        "ev_date": agg["last"], "refs": agg["refs"], "value": agg["value"], "currency": agg["currency"],
        "extra": [{"calls": int(k), "median_gap_days": int(gp)} for k, gp in zip(agg["k"], agg["gap"])]}))

    # NEIGHBOUR: first-time group purchase by a regional peer
    vcn = vc[vc["n2"].notna()]
    first = vcn.sort_values("d").drop_duplicates(["bkey", "grp"], keep="first")
    bfirst = vis.groupby("bkey")["d"].min()
    new = first[(first["d"] >= C - D(days=180)) & (first["bkey"].map(bfirst) < first["d"] - D(days=180))]
    if len(new):
        act = vis[(vis["d"] >= C - D(days=365)) & vis["n2"].notna()][["n2", "bkey"]].drop_duplicates()
        bought = set(zip(vis["bkey"], vis["grp"]))
        f = new[["n2", "grp", "bkey", "d", "ref", "value", "currency"]].rename(columns={"bkey": "src"}).merge(act, on="n2")
        f = f[(f["bkey"] != f["src"]).to_numpy() & np.array([(b, gg) not in bought for b, gg in zip(f["bkey"], f["grp"])], dtype=bool)]
        out.append(_df({
            "bkey": f["bkey"], "dv": f["grp"].str[:2], "grp": f["grp"], "rule": "NEIGHBOUR",
            "ws": pd.Series(C, index=f.index), "we": f["d"] + D(days=540), "ev_date": f["d"],
            "refs": f["ref"].map(lambda r: [r]), "value": f["value"], "currency": f["currency"],
            "extra": [{"peer": s, "region": r} for s, r in zip(f["src"], f["n2"])]}))

    fires = pd.concat([o for o in out if len(o)], ignore_index=True)
    fires["C"] = C
    return fires


def overlapping(fires: pd.DataFrame, M0: pd.Timestamp, M1: pd.Timestamp) -> pd.DataFrame:
    """Fires whose predicted window overlaps [M0, M1)."""
    return fires[(fires["ws"] < M1) & (fires["we"] >= M0)]
