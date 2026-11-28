"""Polish annual procurement plans (BZP "Plan postepowan", TenderPlanNotice) for the dataset's Polish buyers.

Source: e-Zamowienia board API (ezamowienia.gov.pl/mo-board), public, no key.
  list    Board/Search?NoticeType=TenderPlanNotice&PublicationDateFrom=..&PublicationDateTo=..&PageNumber=n
          (10 per page; each plan appears once, at the publication date of its LATEST version)
  detail  Board/GetNoticeQuery?noticeNumber=<bzp>/<vv>/P  -> HTML of version vv
Phases (all cached in $PL_CACHE, default <scratchpad>/pl_cache; never inside the repo):
  list    every plan in Poland whose latest version was published 2024-01-01 .. today  -> list/<yyyy-mm>.json
  detail  for plans of OUR buyers (matched by NIP, then exact normalised name): version 01, the latest
          version and up to MAX_VERSIONS in between (evenly spaced), parsed at once into notices/<id>.json.
          Raw HTML is never written to disk. Person contact fields (names, e-mails, phones, addresses) are
          not parsed: only the buyer's name, national id (NIP/REGON), plan year, version, date and the items.
  items   flatten to plan_items.parquet (+ CPV division classifier: see pl_plan_cpv in this file)
  bzp     national BZP ContractNotices of our buyers (2021+) -> bzp_calls.parquet (optional)

Usage: python web/pipeline/fetch_pl_plans.py [list|detail|items|bzp|all]
"""
import concurrent.futures as cf
import datetime as dt
import html as htmlmod
import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request

import pandas as pd

SCRATCH = "/tmp/claude-0/-home-user-viran-prompt/cb198116-8bec-5130-afbb-4f1607772e2c/scratchpad"
CACHE = os.environ.get("PL_CACHE", os.path.join(SCRATCH, "pl_cache"))
TED_CACHE = os.environ.get("TED_CACHE", os.path.join(SCRATCH, "ted_cache"))
IDS = os.environ.get("PL_IDS", os.path.join(SCRATCH, "ids_cache", "buyer_ids_PL.parquet"))
LLM = os.environ.get("PL_LLM", os.path.join(SCRATCH, "llm", "buyermatch", "llm_matches.parquet"))
BASE = "https://ezamowienia.gov.pl/mo-board/api/v1/"
UA = {"User-Agent": "Mozilla/5.0 (research-client)", "Accept": "application/json"}
THREADS = 3
MAX_VERSIONS = 14
LIST_FROM = dt.date(2024, 1, 1)
NOTICE_URL = "https://ezamowienia.gov.pl/mo-client-board/bzp/notice-details/id/{oid}"
KEEP_LIST = ("noticeNumber", "bzpNumber", "publicationDate", "organizationName", "organizationCity", "organizationProvince",
             "organizationNationalId", "organizationId", "objectId", "outdated")


def get(path, retries=5, **q):
    u = BASE + path + "?" + urllib.parse.urlencode(q)
    err = None
    for a in range(retries):
        try:
            with urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=60) as r:
                return json.load(r)
        except Exception as e:  # noqa: BLE001
            err = e
            time.sleep(2 * (a + 1) ** 2)
    raise err


# ------------------------------------------------------------------ list
def list_month(y, m, today):
    out_p = os.path.join(CACHE, "list", f"{y}-{m:02d}.json")
    lo = dt.date(y, m, 1)
    hi = (lo + dt.timedelta(days=32)).replace(day=1) - dt.timedelta(days=1)
    final = hi < today - dt.timedelta(days=2)
    if os.path.exists(out_p) and final:
        return json.load(open(out_p))
    rows, seen = [], set()
    for page in range(1, 5000):
        r = get("Board/Search", NoticeType="TenderPlanNotice", PublicationDateFrom=lo.isoformat(), PublicationDateTo=min(hi, today).isoformat(),
                SortingColumnName="PublicationDate", SortingDirection="ASC", PageNumber=page)
        for x in r:
            if x["noticeNumber"] not in seen:
                seen.add(x["noticeNumber"])
                rows.append({k: x.get(k) for k in KEEP_LIST})
        if len(r) < 10:
            break
        time.sleep(0.15)
    json.dump(rows, open(out_p, "w"), ensure_ascii=False)
    print(f"  list {y}-{m:02d}: {len(rows)} plans", flush=True)
    return rows


def phase_list():
    os.makedirs(os.path.join(CACHE, "list"), exist_ok=True)
    today = dt.date.today()
    months = []
    d = LIST_FROM
    while d <= today:
        months.append((d.year, d.month))
        d = (d + dt.timedelta(days=32)).replace(day=1)
    with cf.ThreadPoolExecutor(THREADS) as ex:
        res = list(ex.map(lambda ym: list_month(*ym, today), months))
    df = pd.DataFrame([r for x in res for r in x]).drop_duplicates("noticeNumber")
    df.to_parquet(os.path.join(CACHE, "plans_list.parquet"))
    print(f"list: {len(df)} plans, {df['organizationNationalId'].nunique()} buyers")
    return df


# ------------------------------------------------------------------ matching plans to our buyers
def norm_nip(x):
    x = re.sub(r"\D", "", str(x or ""))
    return x or None


def our_buyers():
    """bkey -> preferred names of the dataset's Polish buyers (TED cache + dataset spellings)."""
    sys.path.insert(0, os.path.dirname(__file__))
    from load import norm_name  # noqa: E402
    parts = []
    for f in ("ted_history.parquet", "ted_2026.parquet"):
        p = os.path.join(TED_CACHE, f)
        if os.path.exists(p):
            t = pd.read_parquet(p, columns=["bkey", "buyer", "country"])
            parts.append(t[t["country"] == "PL"])
    b = pd.concat(parts).dropna().drop_duplicates()
    b["nk"] = b["buyer"].map(norm_name)
    return b, norm_name


def match_plans(pl):
    """Adds bkey + method to the plan list. Order: NIP (agent A's buyer_ids_PL), exact normalised name (bkey or any TED
    spelling of that buyer), LLM matches (relation same/department) on the plan's organisation name."""
    b, norm_name = our_buyers()
    pl = pl.copy()
    pl["nip"] = pl["organizationNationalId"].map(norm_nip)
    pl["nk"] = pl["organizationName"].map(norm_name)
    pl["bkey"], pl["method"] = None, None
    if os.path.exists(IDS):
        ids = pd.read_parquet(IDS)
        col = next((c for c in ("id_norm", "nip", "NIP", "national_id") if c in ids.columns), None)
        if col:
            ids = ids.assign(nip=ids[col].map(norm_nip)).dropna(subset=["nip"])
            if "id_kind" in ids.columns:
                ids = ids[ids["id_kind"].isin(["NIP", "REGON"])]
            ids = ids[ids["bkey"].isin(set(b["bkey"]))]
            # an id shared by name variants: keep the bkey with the most notices
            ids = ids.sort_values("n_notices", ascending=False) if "n_notices" in ids.columns else ids
            m = ids.drop_duplicates("nip").set_index("nip")["bkey"]
            hit = pl["nip"].map(m)
            m2 = m.copy()
            m2.index = m2.index.str.lstrip("0")
            hit = hit.fillna(pl["nip"].str.lstrip("0").map(m2[~m2.index.duplicated()]))
            pl.loc[hit.notna(), "bkey"] = hit[hit.notna()]
            pl.loc[hit.notna(), "method"] = "nip"
    nk2b = b.drop_duplicates("nk").set_index("nk")["bkey"]
    by_key = pd.Series({k: k for k in b["bkey"].unique()})
    todo = pl["bkey"].isna()
    hit = ("PL|" + pl.loc[todo, "nk"].fillna("")).map(by_key)
    hit = hit.fillna(pl.loc[todo, "nk"].map(nk2b))
    pl.loc[hit[hit.notna()].index, "bkey"] = hit[hit.notna()]
    pl.loc[hit[hit.notna()].index, "method"] = "name"
    if os.path.exists(LLM):
        llm = pd.read_parquet(LLM)
        if {"bkey", "relation"} <= set(llm.columns):
            llm = llm[llm["relation"].isin(["same", "department"])]
            ncol = next((c for c in ("plan_name", "candidate_name", "name", "org_name", "organizationName") if c in llm.columns), None)
            nipcol = next((c for c in ("nip", "candidate_nip", "national_id") if c in llm.columns), None)
            todo = pl["bkey"].isna()
            if nipcol:
                m = llm.assign(k=llm[nipcol].map(norm_nip)).dropna(subset=["k"]).drop_duplicates("k").set_index("k")["bkey"]
                hit = pl.loc[todo, "nip"].map(m)
            elif ncol:
                m = llm.assign(k=llm[ncol].map(norm_name)).dropna(subset=["k"]).drop_duplicates("k").set_index("k")["bkey"]
                hit = pl.loc[todo, "nk"].map(m)
            else:
                hit = pd.Series(dtype=object)
            hit = hit[hit.notna()]
            pl.loc[hit.index, "bkey"] = hit
            pl.loc[hit.index, "method"] = "llm"
    # a NIP matched by name once is the same buyer for all its plans
    nipmap = pl.dropna(subset=["bkey", "nip"]).drop_duplicates("nip").set_index("nip")
    todo = pl["bkey"].isna() & pl["nip"].isin(nipmap.index)
    pl.loc[todo, "bkey"] = pl.loc[todo, "nip"].map(nipmap["bkey"])
    pl.loc[todo, "method"] = pl.loc[todo, "nip"].map(nipmap["method"]) + "+nip"
    return pl, b


# ------------------------------------------------------------------ detail (parse in memory; no HTML on disk)
ROMAN = {"I": 1, "II": 2, "III": 3, "IV": 4}
MONTHS_PL = {"stycz": 1, "luty": 2, "lut": 2, "marz": 3, "kwie": 4, "maj": 5, "czerw": 6, "lip": 7, "sierp": 8, "wrze": 9,
             "paźdz": 10, "pazdz": 10, "listop": 11, "grud": 12}


def parse_term(s):
    """'IV kwartał 2026' / 'II-III kwartał' / '03.2026' / 'marzec 2026' -> (first month, last month) or (None, None)."""
    s0 = (s or "").strip()
    s = s0.lower().replace(" ", "")
    m = re.match(r"(iv|iii|ii|i|[1-4])(?:kw|kwarta|\.|-|–|kw\.)?(?:[-–](iv|iii|ii|i|[1-4]))?.*kwarta", s)
    if m:
        q1 = ROMAN.get(m.group(1).upper()) or int(m.group(1))
        q2 = ROMAN.get((m.group(2) or "").upper()) or (int(m.group(2)) if m.group(2) and m.group(2).isdigit() else q1)
        return 3 * q1 - 2, 3 * q2
    m = re.match(r"(\d{1,2})[./-](\d{4})", s)
    if m and 1 <= int(m.group(1)) <= 12:
        return int(m.group(1)), int(m.group(1))
    for k, v in MONTHS_PL.items():
        if s.startswith(k):
            return v, v
    return None, None


def tokens(h):
    h = re.sub(r"<style.*?</style>", "", h, flags=re.S)
    toks = [x.replace("\xa0", " ").strip() for x in htmlmod.unescape(re.sub(r"<[^>]+>", "\x01", h)).split("\x01")]
    return [x for x in toks if x]


ITEM = re.compile(r"([12])\.([123])\.(\d+)")
MONEY = re.compile(r"^[\d\s.,]+(PLN|EUR|zł)?$", re.I)


def parse_notice(h, number):
    """Header + items of one plan version. Contact lines (address, e-mail, phone, website) are skipped by design."""
    toks = tokens(h)
    head = " ".join(toks[:12])
    ym = re.search(r"na rok\s*((?:\d\s*){4})", head)
    vm = re.search(r"Wersja nr\s*(\d+)", head)
    pm = re.search(r"w dniu\s*(\d{1,2})\.(\d{1,2})\.(\d{4})", head)
    nip = None
    for i, x in enumerate(toks[:40]):
        if x.startswith("Krajowy numer identyfikacyjny"):
            nip = next((t for t in toks[i + 1:i + 4] if re.fullmatch(r"[\d\s-]{7,}", t)), None)
            break
    name = next((x[6:].strip() for x in toks[:30] if x.startswith("Nazwa:")), None)
    items = []
    for j, x in enumerate(toks):
        m = ITEM.fullmatch(x)
        if not m or j + 4 >= len(toks):
            continue
        subj, proc, val, term = toks[j + 1:j + 5]
        if not MONEY.match(val.replace(" ", "")):
            # value missing: shift
            val, term = "", toks[j + 3]
        v = re.sub(r"[^\d,]", "", val).replace(",", ".")
        m1, m2 = parse_term(term)
        upd = None
        for t in toks[j + 5:j + 14]:
            if ITEM.fullmatch(t) or t[:1].isdigit() and len(t) < 3:
                break
            tl = t.lower()
            if any(w in tl for w in ("rezygnac", "usuni", "wykreśl")):
                upd = "removed"
            elif "zmian" in tl and upd is None:
                upd = "changed"
            elif "dodan" in tl and upd is None:
                upd = "added"
        items.append(dict(pos=x, sect="aboveEU" if m.group(1) == "2" else "belowEU", kind={"1": "works", "2": "supplies", "3": "services"}[m.group(2)],
                          subject=subj[:300], procedure=proc[:120], value_pln=float(v) if re.fullmatch(r"\d+(\.\d+)?", v) else None,
                          term=term[:40], m_from=m1, m_to=m2, update=upd))
    return dict(number=number, plan_year=int(ym.group(1).replace(" ", "")) if ym else None, version=int(vm.group(1)) if vm else None,
                pub_date=f"{pm.group(3)}-{int(pm.group(2)):02d}-{int(pm.group(1)):02d}" if pm else None,
                buyer_name=name, nip=norm_nip(nip), items=items)


def fetch_version(bzp, v):
    number = f"{bzp}/{v:02d}/P"
    p = os.path.join(CACHE, "notices", number.replace("/", "_").replace(" ", "") + ".json")
    if os.path.exists(p):
        return json.load(open(p))
    try:
        r = get("Board/GetNoticeQuery", noticeNumber=number)
    except Exception as e:  # noqa: BLE001
        print(f"  fail {number}: {e}", flush=True)
        return None
    h = (r or {}).get("html") if isinstance(r, dict) else None
    if not h:
        out = dict(number=number, missing=True)
    else:
        out = parse_notice(h, number)
    json.dump(out, open(p, "w"), ensure_ascii=False)
    time.sleep(0.1)
    return out


def versions_to_fetch(latest):
    if latest <= MAX_VERSIONS:
        return list(range(1, latest + 1))
    step = (latest - 1) / (MAX_VERSIONS - 1)
    return sorted({1, latest, *[int(round(1 + i * step)) for i in range(MAX_VERSIONS)]})


def phase_detail():
    os.makedirs(os.path.join(CACHE, "notices"), exist_ok=True)
    pl = pd.read_parquet(os.path.join(CACHE, "plans_list.parquet"))
    pl, _ = match_plans(pl)
    pl.drop(columns=["nk"]).to_parquet(os.path.join(CACHE, "plans_matched.parquet"))
    mine = pl[pl["bkey"].notna()].copy()
    mine["latest"] = mine["noticeNumber"].str.extract(r"/(\d+)/P$")[0].astype(int)
    jobs = [(b, v) for b, L in zip(mine["bzpNumber"], mine["latest"]) for v in versions_to_fetch(L)]
    print(f"detail: {len(mine)} plans of {mine['bkey'].nunique()} buyers; {len(jobs)} versions to fetch/parse", flush=True)
    t0 = time.time()
    with cf.ThreadPoolExecutor(THREADS) as ex:
        for i, _ in enumerate(ex.map(lambda a: fetch_version(*a), jobs)):
            if i % 500 == 0:
                print(f"  {i}/{len(jobs)} ({time.time() - t0:.0f}s)", flush=True)
    return pl


# ------------------------------------------------------------------ items + CPV division
def train_classifier():
    """Char n-gram TF-IDF + logistic SGD on Polish TED titles published before 2026-01-01 (subject part of the title)."""
    from sklearn.feature_extraction.text import TfidfVectorizer
    from sklearn.linear_model import SGDClassifier
    cols = ["country", "d", "dv", "title"]
    h = pd.concat([pd.read_parquet(os.path.join(TED_CACHE, f), columns=cols) for f in ("ted_history.parquet", "ted_2026.parquet")
                   if os.path.exists(os.path.join(TED_CACHE, f))])
    h = h[(h["country"] == "PL")].dropna(subset=["title", "dv"]).drop_duplicates()
    subj = lambda s: s.str.split(" – ").str[-1].str.split(": ").str[-1].str.lower()
    tr = h[h["d"] < "2026-01-01"]
    tr = tr.sample(min(len(tr), 120000), random_state=0)
    vec = TfidfVectorizer(analyzer="char_wb", ngram_range=(3, 5), min_df=3, max_features=300000, sublinear_tf=True)
    clf = SGDClassifier(loss="log_loss", alpha=2e-6, max_iter=15, random_state=0).fit(vec.fit_transform(subj(tr["title"])), tr["dv"])
    te = h[h["d"] >= "2026-01-01"]
    acc = float((clf.predict(vec.transform(subj(te["title"]))) == te["dv"]).mean()) if len(te) else None
    print(f"  classifier: trained on {len(tr)} PL TED titles < 2026, top-1 accuracy on {len(te)} 2026 titles: {acc:.3f}", flush=True)
    return vec, clf, acc


def phase_items():
    import numpy as np
    pl = pd.read_parquet(os.path.join(CACHE, "plans_matched.parquet"))
    pl = pl[pl["bkey"].notna()]
    meta = pl.set_index("bzpNumber")
    rows = []
    for f in os.listdir(os.path.join(CACHE, "notices")):
        x = json.load(open(os.path.join(CACHE, "notices", f)))
        if x.get("missing") or not x.get("items"):
            continue
        bzp = x["number"].rsplit("/", 2)[0]
        if bzp not in meta.index:
            continue
        mrow = meta.loc[bzp]
        for it in x["items"]:
            rows.append(dict(plan_no=bzp, version=x["version"], pub_date=x["pub_date"], year=x["plan_year"], buyer_name=x["buyer_name"],
                             nip=x["nip"] or mrow["nip"], bkey=mrow["bkey"], match=mrow["method"], object_id=mrow["objectId"],
                             latest_number=mrow["noticeNumber"], **it))
    it = pd.DataFrame(rows)
    it["pub_date"] = pd.to_datetime(it["pub_date"])
    vec, clf, acc = train_classifier()
    P = clf.predict_proba(vec.transform(it["subject"].fillna("").str.lower()))
    top = np.argsort(-P, axis=1)[:, :2]
    cls = clf.classes_
    it["dv1"], it["p1"] = cls[top[:, 0]], P[np.arange(len(P)), top[:, 0]].round(3)
    it["dv2"], it["p2"] = cls[top[:, 1]], P[np.arange(len(P)), top[:, 1]].round(3)
    it = it.rename(columns={"m_from": "month_from", "m_to": "month_to"})
    it.to_parquet(os.path.join(CACHE, "plan_items.parquet"))
    st = {"plans_listed_poland": int(len(pd.read_parquet(os.path.join(CACHE, "plans_list.parquet")))),
          "plans_ours": int(pl["bzpNumber"].nunique()), "buyers_ours": int(pl["bkey"].nunique()),
          "versions_parsed": int(it.groupby(["plan_no", "version"]).ngroups), "items": int(len(it)),
          "items_by_year": {str(k): int(v) for k, v in it.drop_duplicates(["plan_no", "version", "pos"]).groupby("year").size().items()},
          "classifier_acc_2026": round(acc, 3) if acc else None,
          "match_by_method": {str(k): int(v) for k, v in pl.drop_duplicates("bkey")["method"].value_counts().items()}}
    json.dump(st, open(os.path.join(CACHE, "plan_stats.json"), "w"), indent=1)
    print(json.dumps(st, indent=1))


# ------------------------------------------------------------------ BZP national ContractNotices (optional)
def phase_bzp():
    pl = pd.read_parquet(os.path.join(CACHE, "plans_matched.parquet"))
    nips = pl.dropna(subset=["bkey", "nip"]).drop_duplicates("nip").set_index("nip")["bkey"]
    os.makedirs(os.path.join(CACHE, "bzp"), exist_ok=True)
    rows = []
    d = dt.date(2021, 1, 1)
    today = dt.date.today()
    months = []
    while d <= today:
        months.append(d)
        d = (d + dt.timedelta(days=32)).replace(day=1)

    def month(lo):
        p = os.path.join(CACHE, "bzp", lo.strftime("%Y-%m") + ".json")
        hi = (lo + dt.timedelta(days=32)).replace(day=1)
        if os.path.exists(p) and hi < today:
            return json.load(open(p))
        out = []
        for page in range(1, 2000):
            r = get("notice", NoticeType="ContractNotice", PublicationDateFrom=lo.isoformat() + "T00:00:00",
                    PublicationDateTo=hi.isoformat() + "T00:00:00", PageSize=500, PageNumber=page)
            for x in r:
                nid = norm_nip(x.get("organizationNationalId"))
                if nid in nips.index:
                    out.append(dict(nip=nid, buyer=x.get("organizationName"), date=(x.get("publicationDate") or "")[:10],
                                    cpv=(x.get("cpvCode") or "")[:10], tender_id=x.get("tenderId"), notice=x.get("noticeNumber"),
                                    below_eu=x.get("isTenderAmountBelowEU"), order_type=x.get("orderType")))
            if len(r) < 500:
                break
        json.dump(out, open(p, "w"), ensure_ascii=False)
        print(f"  bzp {lo:%Y-%m}: {len(out)}", flush=True)
        return out

    with cf.ThreadPoolExecutor(2) as ex:
        res = list(ex.map(month, months))
    df = pd.DataFrame([r for x in res for r in x])
    df["bkey"] = df["nip"].map(nips)
    df.to_parquet(os.path.join(CACHE, "bzp_calls.parquet"))
    print(f"bzp: {len(df)} contract notices of {df['bkey'].nunique()} buyers")


if __name__ == "__main__":
    os.makedirs(CACHE, exist_ok=True)
    ph = sys.argv[1] if len(sys.argv) > 1 else "all"
    if ph in ("list", "all"):
        phase_list()
    if ph in ("detail", "all"):
        phase_detail()
    if ph in ("items", "all"):
        phase_items()
    if ph in ("bzp",):
        phase_bzp()
