"""EIB signed loans -> $CACHE_DIR/eib_loans.parquet (one row per signed loan tranche, EU + EEA + UK, 2015 onwards).

Source: the open JSON feeds behind eib.org "Financed projects" (www.eib.org/en/projects/loans), no key needed.
  1. /provider-eib-plr/app/loans/list?pageable=false  one row per signed tranche: project id, name, country (ISO2),
                                                       sector, signed amount (EUR), signature date. Same data as the
                                                       page's "Export Excel" button (loans/excel), plus the project id.
  2. /provider-eib-plr/app/loans/item/{id}            tranches of a project: account number, amount, status.
  3. /provider-eib-plr/app/pipelines/item/{id}        project sheet: promoter, project status, approval date, and the
                                                       procurement paragraph ("The Promoter is subject to ...").
Raw responses are cached under CACHE_DIR (re-runs only fetch what is missing). Nothing is written into the repo.
The project sheet names organisations only; it holds no contact persons.

    python web/pipeline/fetch_eib.py            # ~5 min the first time, seconds after
"""
import html
import json
import os
import re
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from zoneinfo import ZoneInfo

import pandas as pd

CACHE_DIR = os.environ.get(
    "CACHE_DIR", "/tmp/claude-0/-home-user-viran-prompt/cb198116-8bec-5130-afbb-4f1607772e2c/scratchpad/eib_cache")
BASE = "https://www.eib.org/provider-eib-plr/app"
SINCE = "2015-01-01"
EU_EEA = set("AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE IS LI NO".split())
KEEP = EU_EEA | {"GB"}
LUX = ZoneInfo("Europe/Luxembourg")  # EIB stores dates as local midnight in epoch ms
HEADERS = {"User-Agent": "drawdown-pipeline/1.0", "Accept": "application/json"}

# Procurement paragraph -> who buys: the promoter under the EU directives ("public"), a private firm outside them
# ("private"), or final beneficiaries of an intermediated / framework / fund operation ("intermediated").
PRIVATE_RX = re.compile(r"private (company|companies|entit|sector|promoter|operator|corporat)|not (being )?subject to|"
                        r"not (having )?(the |a )?status of a? ?contracting|not covered by|does not have the status", re.I)
INTERMEDIATED_RX = re.compile(r"final beneficiar|sub-?(loan|project|borrower)|intermediar|investment guidelines|"
                              r"underlying (investment|project)|projects financed under this operation|"
                              r"bénéficiaires finaux|schemes", re.I)
PUBLIC_RX = re.compile(r"tender\w* in accordance with|is subject to the (public procurement|eu)|contracting (authorit|entit)|"
                       r"public (administration|entity|body|sector entity)|procurement (directive|legislation|regime|rules|provisions)|"
                       r"directives? 20\d\d/(17|18|24|25)|guide to procurement|march\w*s publics|appel d.offres", re.I)

def get(url, timeout=120, tries=4):
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers=HEADERS)
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return r.read()
        except Exception:
            if i == tries - 1:
                raise
            time.sleep(2 * (i + 1))


def cached_json(name, url):
    path = os.path.join(CACHE_DIR, name)
    if not os.path.exists(path):
        body = get(url)
        json.loads(body)  # fail before caching garbage
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path + ".tmp", "wb") as f:
            f.write(body)
        os.replace(path + ".tmp", path)
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def day(ms):
    if ms is None:
        return None
    return datetime.fromtimestamp(ms / 1000, tz=timezone.utc).astimezone(LUX).date()


def eur(s):
    if isinstance(s, (int, float)):
        return float(s)
    s = re.sub(r"[^\d.]", "", s or "")
    return float(s) if s else None


def list_rows(refresh=False):
    if refresh and os.path.exists(os.path.join(CACHE_DIR, "loans_list.json")):
        os.remove(os.path.join(CACHE_DIR, "loans_list.json"))
    d = cached_json("loans_list.json", f"{BASE}/loans/list?pageable=false&sortColumn=id&sortDir=asc")
    rows = []
    for x in d["data"]:
        tags = {}
        for t in x.get("primaryTags") or []:
            tags.setdefault(t["subType"], (t.get("value"), t.get("label")))
        amount, ms, _ = x["additionalInformation"]
        rows.append({"project_id": x["id"], "name": x["title"], "country": (tags.get("countries") or (None,))[0],
                     "country_name": (tags.get("countries") or (None, None))[1],
                     "sector": (tags.get("sectors") or (None, None))[1], "amount_eur": eur(amount), "signed": day(ms)})
    return pd.DataFrame(rows)


def details(pid):
    loan = cached_json(f"loans/{pid}.json", f"{BASE}/loans/item/{pid}").get("data") or {}
    proj = cached_json(f"projects/{pid}.json", f"{BASE}/pipelines/item/{pid}").get("data") or {}
    return pid, loan, proj


def clean(s):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", s or ""))).strip()


def procurement_regime(text):
    if not isinstance(text, str) or not text:
        return None
    if PRIVATE_RX.search(text):
        return "private"
    if INTERMEDIATED_RX.search(text):
        return "intermediated"
    if PUBLIC_RX.search(text):
        return "public"
    return "other"


def main():
    refresh = "--refresh" in sys.argv
    os.makedirs(CACHE_DIR, exist_ok=True)
    df = list_rows(refresh)
    print(f"loans list: {len(df)} tranches, {df.project_id.nunique()} projects (all countries, all years)")
    df = df[df.country.isin(KEEP) & (pd.to_datetime(df.signed) >= SINCE)].copy()
    ids = sorted(df.project_id.unique())
    print(f"kept {len(df)} tranches, {len(ids)} projects (EU+EEA+UK, signed >= {SINCE}); fetching project sheets")

    info, parts = {}, {}
    with ThreadPoolExecutor(8) as ex:
        for i, (pid, loan, proj) in enumerate(ex.map(details, ids), 1):
            info[pid] = proj
            parts[pid] = loan.get("loanParts") or []
            if i % 500 == 0:
                print(f"  {i}/{len(ids)}")

    # attach tranche id + status: match list rows to loanParts by (amount to the euro, signature date)
    tranche_id, tranche_status = [], []
    pool = {pid: [(round(p["amount"] or 0), day((p.get("loanPartStatus") or [{}])[0].get("statusDate")),
                   p.get("accountNumber"), (p.get("loanPartStatus") or [{}])[0].get("projectStatus"),
                   (p.get("country") or {}).get("id")) for p in ps] for pid, ps in parts.items()}
    for r in df.itertuples():
        cands = pool.get(r.project_id, [])
        key = round(r.amount_eur or 0)
        hit = next((c for c in cands if c[0] == key and c[1] == r.signed and c[4] == r.country), None) \
            or next((c for c in cands if c[0] == key and c[4] == r.country), None) \
            or next((c for c in cands if c[0] == key), None)
        if hit:
            cands.remove(hit)
        tranche_id.append(hit[2] if hit else None)
        tranche_status.append(hit[3] if hit else None)
    df["tranche_id"] = tranche_id
    df["tranche_status"] = tranche_status

    def p(pid, k):
        return info.get(pid, {}).get(k)

    df["promoter"] = [clean(p(i, "promoter"))[:300] or None for i in df.project_id]
    df["project_status"] = [(p(i, "status") or {}).get("value") for i in df.project_id]
    df["approved"] = [day(p(i, "approvalDate")) for i in df.project_id]
    df["published"] = [day(p(i, "releaseDate")) for i in df.project_id]
    df["procurement"] = [clean(p(i, "procurement"))[:400] or None for i in df.project_id]
    df["procurement_regime"] = df["procurement"].map(procurement_regime)
    df["eu_eea"] = df["country"].isin(EU_EEA)
    df["url"] = "https://www.eib.org/en/projects/all/" + df["project_id"]
    df["signed"] = pd.to_datetime(df["signed"])
    df["approved"] = pd.to_datetime(df["approved"])
    df["published"] = pd.to_datetime(df["published"])
    cols = ["project_id", "tranche_id", "name", "promoter", "country", "country_name", "eu_eea", "sector", "amount_eur",
            "signed", "tranche_status", "project_status", "approved", "published", "procurement_regime", "procurement", "url"]
    df = df[cols].sort_values(["signed", "project_id", "tranche_id"], na_position="last").reset_index(drop=True)
    out = os.path.join(CACHE_DIR, "eib_loans.parquet")
    df.to_parquet(out, index=False)
    print(f"wrote {out}: {len(df)} tranches, {df.project_id.nunique()} projects, "
          f"EUR {df.amount_eur.sum() / 1e9:.1f} bn, promoter known for {df.promoter.notna().mean():.0%}, "
          f"tranche id matched for {df.tranche_id.notna().mean():.0%}; projects by procurement regime: "
          f"{df.drop_duplicates('project_id').procurement_regime.value_counts(dropna=False).to_dict()}")


if __name__ == "__main__":
    main()
