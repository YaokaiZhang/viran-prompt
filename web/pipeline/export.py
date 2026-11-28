"""Turn rule fires + backtest results into the compact JSON the web app reads."""
import hashlib
import os
import re

import duckdb
import numpy as np
import pandas as pd

from load import CPV_DIVISIONS
from rules import RULES, RULE_KEYS, fires_at

RULE_NAME = {r["key"]: r["name"] for r in RULES}
TYPE_LABEL = {"prior_info": "Prior information notice", "competition": "Call for tenders", "award": "Award",
              "modification": "Modification", "cancellation": "Cancellation"}


def slug(bkey):
    return bkey.split("|")[0].lower() + "-" + hashlib.sha1(bkey.encode()).hexdigest()[:8]


def ymd(d):
    return None if d is None or pd.isna(d) else pd.Timestamp(d).strftime("%Y-%m-%d")


def ym(d):
    return pd.Timestamp(d).strftime("%Y-%m")


def num(v):
    if v is None or (isinstance(v, float) and (np.isnan(v) or v <= 0)):
        return None
    return round(float(v), 2)


def tokens(t):
    return {w for w in re.findall(r"\w{4,}", (t or "").casefold()) if not w.isdigit()}


def overlap(a, b):
    """Jaccard overlap of title words (>= 4 letters), used only to pick readable showcase cases."""
    A, B = tokens(a), tokens(b)
    return len(A & B) / len(A | B) if A and B else 0.0


def clean_title(t):
    return None if not isinstance(t, str) else re.sub(r"\s+", " ", t).strip()[:160]


class Ctx:
    def __init__(self, n, calls):
        self.n = n
        self.calls = calls
        self.by_ref = n.drop_duplicates("ref").set_index("ref")
        self.names = n.dropna(subset=["bkey"]).groupby("bkey")["buyer"].agg(lambda s: s.value_counts().index[0])
        aw = n[(n["t"] == "award") & n["bkey"].notna()].sort_values("d")
        self.awards = aw

    def last_award(self, bkey, dv, before):
        a = self.awards[(self.awards["bkey"] == bkey) & (self.awards["dv"] == dv) & (self.awards["d"] < before)]
        if not len(a):
            return None
        a = a.iloc[-1]
        return {"date": ymd(a["d"]), "bids": None if pd.isna(a["bids"]) else int(a["bids"]),
                "winner": a["winners"][0] if len(a["winners"]) else None, "notice_ref": a["ref"], "url": a["url"]}

    def ev_item(self, ref, what):
        r = self.by_ref.loc[ref]
        return {"date": ymd(r["d"]), "notice_ref": ref, "url": r["url"], "what": what}

    def evidence(self, fire):
        """Evidence items for one rule fire (all published before the cut-off)."""
        rule, refs, ex = fire["rule"], fire["refs"], fire["extra"]
        items = []
        for ref in refs:
            r = self.by_ref.loc[ref]
            t = clean_title(r["title"]) or "(untitled)"
            if rule == "PIN":
                w = f"Planned purchase published: “{t}”"
            elif rule == "RELAUNCH":
                w = f"Procedure cancelled and not relaunched since: “{t}”"
            elif rule == "EXPIRY":
                win = f", held by {', '.join(ex['winners'])}" if ex and ex.get("winners") else ""
                ren = f"; up to {ex['renewal_max']} renewal(s) allowed" if ex and ex.get("renewal_max") else ""
                w = f"{TYPE_LABEL.get(r['t'], r['t'])} states the contract ends {ex['contract_end']}{win}{ren}: “{t}”"
            elif rule == "CADENCE":
                w = f"Earlier call by the same buyer in this category: “{t}”"
            else:
                w = f"A neighbouring buyer ({self.names.get(ex['peer'], ex['peer'])}, region {ex['region']}) bought this for the first time: “{t}”"
            items.append(self.ev_item(ref, w))
        if rule == "CADENCE" and ex:
            items[-1]["what"] += f" ({ex['calls']} calls so far, median gap {ex['median_gap_days']} days)"
        return items

    def notice_row(self, r):
        return {"date": ymd(r["d"]), "type": r["t"], "title": clean_title(r["title"]), "cpv": r["cpv"],
                "value": num(r["value"]), "currency": r["currency"] if num(r["value"]) else None,
                "notice_ref": r["ref"], "url": r["url"]}


def pair_score(g, weights):
    on = [r for r in sorted(set(g["rule"])) if weights[r]["on"]]
    terms = [{"rule": r, "label": RULE_NAME[r], "weight": round(weights[r]["weight"], 3)} for r in on]
    return min(0.95, sum(t["weight"] for t in terms)), terms


# ---------------------------------------------------------------- forward-looking alerts
def build_alerts(ctx, weights, now, horizon_end, k=60, per_rule_cap=25):
    fires = fires_at(ctx.n, ctx.calls, now)
    start = pd.Timestamp(now.year, now.month, 1) + pd.DateOffset(months=1)  # first full month after the data
    fires = fires[(fires["we"] >= start) & (fires["ws"] <= horizon_end)]
    rows = []
    for (bk, dv), g in fires.groupby(["bkey", "dv"]):
        p, terms = pair_score(g, weights)
        if not terms:
            continue
        on = g[g["rule"].isin([t["rule"] for t in terms])]
        top = max(terms, key=lambda t: t["weight"])["rule"]
        lead = on[on["rule"] == top].sort_values("ev_date").iloc[-1]
        ws, we = max(lead["ws"], start), lead["we"]
        vals = on["value"].dropna()
        vals = vals[vals > 0]
        rows.append(dict(bkey=bk, dv=dv, grp=lead["grp"], p=round(p, 3), terms=terms, top=top, ws=ws, we=we,
                         value=num(vals.max()) if len(vals) else None,
                         currency=on.loc[vals.idxmax(), "currency"] if len(vals) else None,
                         fires=on, last_ev=on["ev_date"].max()))
    df = pd.DataFrame(rows).sort_values(["p", "last_ev"], ascending=[False, False])
    picked, per_rule, per_buyer = [], {}, {}
    for r in df.itertuples():
        if per_rule.get(r.top, 0) >= per_rule_cap or per_buyer.get(r.bkey, 0) >= 2:
            continue
        per_rule[r.top] = per_rule.get(r.top, 0) + 1
        per_buyer[r.bkey] = per_buyer.get(r.bkey, 0) + 1
        picked.append(r)
        if len(picked) >= k:
            break
    alerts = []
    for i, r in enumerate(picked, 1):
        ev = []
        for rule, fr in r.fires.sort_values("ev_date").groupby("rule"):
            items = []
            for f in fr.to_dict("records"):
                items += ctx.evidence(f)
            ev += items[-3:]  # at most the 3 latest items per rule
        la = ctx.last_award(r.bkey, r.dv, now)
        if la:
            bid_txt = f"{la['bids']} bid(s)" if la["bids"] is not None else "bid count not published"
            ev.append({"date": la["date"], "notice_ref": la["notice_ref"], "url": la["url"],
                       "what": f"Last award in this category: {bid_txt}" + (f", won by {la['winner']}" if la["winner"] else "")})
        ev = sorted({e["notice_ref"] + e["what"]: e for e in ev}.values(), key=lambda e: e["date"])
        alerts.append({
            "id": f"A{i:03d}", "rank": i, "buyer": ctx.names[r.bkey], "buyer_slug": slug(r.bkey),
            "country": r.bkey.split("|")[0], "cpv_division": r.dv, "cpv_group": r.grp,
            "cpv_label": CPV_DIVISIONS.get(r.dv, f"CPV {r.dv}"),
            "window": {"from": ym(r.ws), "to": ym(r.we)},
            "probability": r.p, "score_terms": r.terms, "rules": [t["rule"] for t in r.terms],
            "value": r.value, "currency": r.currency,
            "last_award_bids": la["bids"] if la else None, "last_award_winner": la["winner"] if la else None,
            "evidence": ev,
        })
    return alerts


def build_stops(ctx, now, k=15):
    """Cells where every award with a published bid count had exactly one bidder (>= 2 such awards)."""
    a = ctx.awards[ctx.awards["bids"].notna() & ctx.awards["grp"].notna()]
    g = a.groupby(["bkey", "grp"]).agg(nb=("bids", "size"), mx=("bids", "max"), last=("d", "max"),
                                         refs=("ref", list), wins=("winners", lambda s: [w for ws in s for w in ws]))
    g = g[(g["nb"] >= 2) & (g["mx"] == 1)].sort_values(["nb", "last"], ascending=False).head(k)
    out = []
    for i, ((bk, grp), r) in enumerate(g.iterrows(), 1):
        wins = pd.Series(r["wins"]).value_counts() if r["wins"] else pd.Series(dtype=int)
        inc = wins.index[0] if len(wins) else None
        ev = [ctx.ev_item(ref, f"Award with a single bid{' (won by ' + ', '.join(ctx.by_ref.loc[ref]['winners'][:2]) + ')' if len(ctx.by_ref.loc[ref]['winners']) else ''}: “{clean_title(ctx.by_ref.loc[ref]['title'])}”") for ref in r["refs"][-4:]]
        out.append({
            "id": f"S{i:03d}", "kind": "single_bid_cell", "buyer": ctx.names[bk], "buyer_slug": slug(bk),
            "country": bk.split("|")[0], "cpv_division": grp[:2], "cpv_group": grp,
            "cpv_label": CPV_DIVISIONS.get(grp[:2], f"CPV {grp[:2]}"),
            "reason": f"All {int(r['nb'])} awards with a published bid count in this category drew a single bid"
                      + (f"; most frequent winner: {inc}" if inc else "") + ". Expect an incumbent-shaped tender.",
            "awards_counted": int(r["nb"]), "incumbent": inc, "evidence": ev,
        })
    return out


# ---------------------------------------------------------------- historical cases
def build_cases(ctx, bt, n_hits=8, n_fp=2, n_missed=1):
    wlog = {w["cutoff"]: w["rules"] for w in bt["weights_log"]}
    cand = []
    for h in bt["hits"]:
        if h["targets"] is None:
            continue
        w = wlog[h["C"].strftime("%Y-%m-%d")]
        f = h["fires"][h["fires"]["rule"].map(lambda r: w[r]["on"])]
        if not len(f):
            continue
        best = None
        for _, tg in h["targets"].iterrows():
            for _, fr in f.iterrows():
                for ref in fr["refs"]:
                    sim = overlap(ctx.by_ref.loc[ref]["title"], tg["title"])
                    if best is None or sim > best[0]:
                        best = (sim, fr, ref, tg)
        sim, sig, ref, tgt = best
        sig = sig.copy()
        sig["sig_ref"] = ref
        sig["sig_date"] = ctx.by_ref.loc[ref]["d"]
        cand.append((h, f, sig, tgt, sim))
    # showcase choice (display only, metrics use every hit): the signal whose title best matches the call,
    # at most 3 per rule and 2 per country, one per buyer
    cand.sort(key=lambda c: (-round(c[4], 2), -(c[3]["d"] - c[2]["sig_date"]).days))
    picked, seen_b, per_rule, seen_c = [], set(), {}, {}
    for c in cand:
        h, f, sig, tgt, sim = c
        if h["bkey"] in seen_b or per_rule.get(sig["rule"], 0) >= 3 or seen_c.get(h["bkey"][:2], 0) >= 2:
            continue
        seen_b.add(h["bkey"]); per_rule[sig["rule"]] = per_rule.get(sig["rule"], 0) + 1
        seen_c[h["bkey"][:2]] = seen_c.get(h["bkey"][:2], 0) + 1
        picked.append(c)
        if len(picked) >= n_hits:
            break
    cases = []
    for i, (h, f, sig, tgt, sim) in enumerate(picked, 1):
        ev = []
        for fr in f.sort_values("ev_date").to_dict("records"):
            ev += ctx.evidence(fr)
        cases.append({
            "id": f"H{i:02d}", "outcome": "hit", "buyer": ctx.names[h["bkey"]], "buyer_slug": slug(h["bkey"]),
            "country": h["bkey"].split("|")[0], "cpv_division": h["dv"], "cpv_label": CPV_DIVISIONS.get(h["dv"], ""),
            "rules": sorted(set(f["rule"])), "cutoff": ymd(h["C"]), "probability": round(h["p"], 3),
            "signal": {"date": ymd(sig["sig_date"]), "rule": sig["rule"], "notice_ref": sig["sig_ref"],
                       "title": clean_title(ctx.by_ref.loc[sig["sig_ref"]]["title"]), "url": ctx.by_ref.loc[sig["sig_ref"]]["url"]},
            "title_overlap": round(sim, 2),
            "predicted_window": {"from": ym(max(f["ws"].min(), h["C"])), "to": ym(f["we"].max())},
            "tender": {"date": ymd(tgt["d"]), "title": clean_title(tgt["title"]), "notice_ref": tgt["ref"], "url": tgt["url"],
                       "value": num(tgt["value"]), "currency": tgt["currency"] if num(tgt["value"]) else None},
            "lead_days": int((tgt["d"] - sig["sig_date"]).days),
            "lead_days_from_cutoff": int((tgt["d"] - h["C"]).days),
            "evidence": ev,
            "summary": f"Signal public on {ymd(sig['sig_date'])} ({RULE_NAME[sig['rule']]}); flagged at the {ymd(h['C'])} cut-off; "
                       f"call published {ymd(tgt['d'])}, {int((tgt['d'] - sig['sig_date']).days)} days after the signal.",
        })
    # honest misses (1): highest-scored flags with no call from the pair in the scored month nor afterwards
    end = ctx.n["d"].max()
    fps = sorted([h for h in bt["hits"] if h["targets"] is None], key=lambda h: (-h["p"], h["C"]))
    seen = set()
    for h in fps:
        if len([c for c in cases if c["outcome"] == "false_alarm"]) >= n_fp:
            break
        if h["bkey"] in seen or h["bkey"] in seen_b:
            continue
        later = ctx.calls[(ctx.calls["bkey"] == h["bkey"]) & (ctx.calls["dv"] == h["dv"]) & (ctx.calls["d"] >= h["C"])]
        if len(later):
            continue
        w = wlog[h["C"].strftime("%Y-%m-%d")]
        f = h["fires"][h["fires"]["rule"].map(lambda r: w[r]["on"])]
        seen.add(h["bkey"])
        ev = []
        for fr in f.sort_values("ev_date").to_dict("records"):
            ev += ctx.evidence(fr)
        cases.append({
            "id": f"M{len(cases) - len(picked) + 1:02d}", "outcome": "false_alarm", "buyer": ctx.names[h["bkey"]],
            "buyer_slug": slug(h["bkey"]), "country": h["bkey"].split("|")[0], "cpv_division": h["dv"],
            "cpv_label": CPV_DIVISIONS.get(h["dv"], ""), "rules": sorted(set(f["rule"])), "cutoff": ymd(h["C"]),
            "probability": round(h["p"], 3), "signal": None,
            "predicted_window": {"from": ym(max(f["ws"].min(), h["C"])), "to": ym(f["we"].max())},
            "tender": None, "lead_days": None, "lead_days_from_cutoff": None, "evidence": ev,
            "summary": f"Flagged at the {ymd(h['C'])} cut-off with p={h['p']:.2f}, but no call from this buyer in this category "
                       f"appeared in the scored month or by the end of the data ({ymd(end)}).",
        })
    # missed (2): biggest call in a scored month from a buyer+category we had seen before, but did not flag
    flagged = {(h["C"], h["bkey"], h["dv"]) for h in bt["hits"]}
    missed = []
    for m in bt["monthly"]:
        C = pd.Timestamp(m["cutoff"])
        M0 = C + pd.DateOffset(months=3)
        tg = ctx.calls[(ctx.calls["d"] >= M0) & (ctx.calls["d"] < M0 + pd.DateOffset(months=1)) & ctx.calls["bkey"].notna()]
        vis = ctx.calls[ctx.calls["d"] < C]
        seenp = set(zip(vis["bkey"], vis["dv"]))
        for t in tg.itertuples():
            if (t.bkey, t.dv) in seenp and (C, t.bkey, t.dv) not in flagged and t.currency == "EUR" and num(t.value):
                missed.append((t.value, C, t))
    missed.sort(key=lambda x: -x[0])
    for val, C, t in missed[:n_missed]:
        prior = ctx.calls[(ctx.calls["bkey"] == t.bkey) & (ctx.calls["dv"] == t.dv) & (ctx.calls["d"] < C)]
        cases.append({
            "id": f"M{len(cases) - len(picked) + 1:02d}", "outcome": "missed", "buyer": ctx.names[t.bkey],
            "buyer_slug": slug(t.bkey), "country": t.bkey.split("|")[0], "cpv_division": t.dv,
            "cpv_label": CPV_DIVISIONS.get(t.dv, ""), "rules": [], "cutoff": ymd(C), "probability": None, "signal": None,
            "predicted_window": None,
            "tender": {"date": ymd(t.d), "title": clean_title(t.title), "notice_ref": t.ref, "url": t.url,
                       "value": num(t.value), "currency": t.currency},
            "lead_days": None, "lead_days_from_cutoff": None,
            "evidence": [ctx.ev_item(r, f"Earlier call by this buyer in this category: “{clean_title(ctx.by_ref.loc[r]['title'])}”") for r in prior["ref"].tolist()[-3:]],
            "summary": f"The buyer had {len(prior)} earlier call(s) in this category before the {ymd(C)} cut-off, but no rule's window "
                       f"covered {M0.strftime('%b %Y')}; the naive repeat-buyer baseline would have caught it.",
        })
    return cases


# ---------------------------------------------------------------- buyers
def build_buyers(ctx, alerts, stops, cases, max_notices=40):
    keys = {}
    for coll, field in ((alerts, "alerts"), (stops, "stops"), (cases, "cases")):
        for a in coll:
            keys.setdefault(a["buyer_slug"], {"alerts": [], "stops": [], "cases": []})[field].append(a["id"])
    bk_by_slug = {slug(b): b for b in ctx.names.index}
    out = {}
    for s, refs in keys.items():
        bk = bk_by_slug[s]
        rows = ctx.n[ctx.n["bkey"] == bk].sort_values("d")
        out[s] = {"name": ctx.names[bk], "country": bk.split("|")[0], "notice_count": int(len(rows)),
                  "notices": [ctx.notice_row(r) for _, r in rows.tail(max_notices).iterrows()], **refs}
    return out


# ---------------------------------------------------------------- EU funds
RRF_RE = (r"recovery and resilience|next ?generation ?eu|nextgenerationeu|\bpnrr\b|plan de recuperaci|\bprtr\b|"
          r"krajow\w* plan\w* odbudowy|\bkpo\b|elpymis|\bnpoo\b|aufbau- und resilienz|redresare (ș|ş)i rezilien|"
          r"helyre\w*llítási|\brrf\b|plano de recupera\w+ e resili|\bprr\b")


def build_cliff(data_dir, start="2025-12-01"):
    path = os.path.join(data_dir, "notices.parquet").replace("'", "''")
    df = duckdb.sql(f"""
        SELECT strftime(published_at, '%Y-%m') m, country,
               count(*) calls,
               count(*) FILTER (WHERE ted_fields LIKE '%"eu-funds"%') eu_funded,
               count(*) FILTER (WHERE regexp_matches(lower(coalesce(title,'') || ' ' || coalesce(description,'')), '{RRF_RE}')) rrf_mentions
        FROM '{path}'
        WHERE notice_type = 'competition' AND source = 'ted' AND published_at >= '{start}'
        GROUP BY ALL ORDER BY ALL""").df()
    months = sorted(df["m"].unique())
    tot = df.groupby("m")[["calls", "eu_funded", "rrf_mentions"]].sum()
    series = [{"month": m, "calls": int(tot.loc[m, "calls"]), "eu_funded": int(tot.loc[m, "eu_funded"]),
               "eu_share": round(tot.loc[m, "eu_funded"] / tot.loc[m, "calls"], 3),
               "rrf_mentions": int(tot.loc[m, "rrf_mentions"])} for m in months]
    by_c = []
    for c, g in df.groupby("country"):
        g = g.set_index("m")
        if g["eu_funded"].sum() < 10:
            continue
        by_c.append({"country": c, "eu_funded_total": int(g["eu_funded"].sum()), "calls_total": int(g["calls"].sum()),
                     "monthly": [{"month": m, "calls": int(g["calls"].get(m, 0)), "eu_funded": int(g["eu_funded"].get(m, 0)),
                                  "rrf_mentions": int(g["rrf_mentions"].get(m, 0))} for m in months]})
    by_c.sort(key=lambda x: -x["eu_funded_total"])
    return {"months": months, "total": series, "countries": by_c}


# ---------------------------------------------------------------- empirical rule stats (full data, descriptive)
def lead_stats(n, calls, mask, horizon=365):
    s = n[mask & n["bkey"].notna() & n["dv"].notna()][["ref", "bkey", "dv", "d"]].drop_duplicates("ref")
    c = calls.dropna(subset=["bkey", "dv"])[["bkey", "dv", "d"]].rename(columns={"d": "dc"})
    m = s.merge(c, on=["bkey", "dv"])
    m = m[m["dc"] > m["d"]]
    lead = m.groupby("ref")["dc"].min() - s.set_index("ref")["d"]
    lead = lead.dropna().dt.days
    obs = s[s["d"] <= n["d"].max() - pd.Timedelta(days=horizon)]
    followed = lead.reindex(obs["ref"]).dropna()
    followed = followed[followed <= horizon]
    q = np.percentile(lead, [25, 50, 75]).round().astype(int).tolist() if len(lead) else [None] * 3
    return {"signals": int(len(s)), "followed_by_call": int(len(lead)), "lead_days_p25": q[0], "lead_days_median": q[1],
            "lead_days_p75": q[2], f"share_followed_within_{horizon}d": round(len(followed) / len(obs), 3) if len(obs) else None,
            f"signals_with_{horizon}d_observed": int(len(obs))}


def expiry_stats(n, calls):
    e = n[n["end"].notna() & n["t"].isin(["award", "competition", "modification"]) & n["bkey"].notna()]
    e = e.sort_values("d").drop_duplicates("tid", keep="last")[["tid", "bkey", "dv", "end", "d"]]
    c = calls.dropna(subset=["bkey", "dv"])[["tid", "bkey", "dv", "d"]]
    m = e.merge(c, on=["bkey", "dv"], suffixes=("", "_c"))
    m = m[(m["tid"] != m["tid_c"]) & (m["d_c"] > m["d"])]
    m["rel"] = (m["d_c"] - m["end"]).dt.days
    m = m[(m["rel"] > -400) & (m["rel"] < 200)]
    rel = m.loc[m.groupby("tid")["rel"].apply(lambda s: s.abs().idxmin())]["rel"]
    q = np.percentile(rel, [25, 50, 75]).round().astype(int).tolist() if len(rel) else [None] * 3
    return {"contracts_with_end_date": int(len(e)), "followed_by_call_near_end": int(len(rel)),
            "call_minus_end_days_p25": q[0], "call_minus_end_days_median": q[1], "call_minus_end_days_p75": q[2],
            "share_inside_window": round(float(((rel >= -270) & (rel <= 30)).mean()), 3) if len(rel) else None}


def cadence_stats(calls):
    g = calls.dropna(subset=["bkey", "dv"]).sort_values("d")
    gap = g.groupby(["bkey", "dv"])["d"].diff().dt.days
    gap = gap[gap >= 30]
    k = g.groupby(["bkey", "dv"]).size()
    return {"pairs_with_2plus_calls": int((k >= 2).sum()), "median_gap_days": int(gap.median()) if len(gap) else None}
