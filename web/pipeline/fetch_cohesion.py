"""Download EU cohesion-policy money signals into CACHE_DIR (never into the repo).

Outputs
  $CACHE_DIR/absorption.json            per country (ISO2), 2021-27 ERDF + CF + ESF+ + JTF:
                                         total_eu_eur (planned), decided_eu_eur (EU share of selected projects),
                                         declared_eu_eur (EU share of expenditure declared by beneficiaries),
                                         paid_eur (Commission net payments: pre-financing + interim), paid_share, as_of
  $CACHE_DIR/absorption_programmes.json the same per programme (CCI) and fund (no Commission payments here)
  $CACHE_DIR/projects.parquet           Kohesio list of operations (Art. 49 CPR lists, harmonised), 2021-27 and 2014-20:
                                         op_id, period, country, beneficiary, beneficiary_id, total_eur, eu_eur,
                                         start, end, category, category_label, fund, programme, nuts2, nuts3, name

Sources (open, no key)
  cohesiondata.ec.europa.eu (Socrata)  3git-md5z  "2021-2027 Finances Detailed Planned vs Implemented (timeseries)"
                                       f9jb-cnjz  "COM payments to MS (Absorption) for 2021-2027"
  kohesio.ec.europa.eu                 /api/data/object?id=data/projects-<period>/latest/<CC>-pp<yy>-latest.csv

Personal data: Kohesio lists natural persons and sole traders as beneficiaries. Only names that look like an
organisation (legal form or public-body word) are kept; all other beneficiary names are set to null.

Usage: CACHE_DIR=/some/dir python web/pipeline/fetch_cohesion.py [--no-projects] [--period 2021-2027]
"""
import argparse
import json
import os
import re
import shutil
import sys
import tempfile
import time
import urllib.parse
import urllib.request

import duckdb

CACHE_DIR = os.environ.get(
    "CACHE_DIR", "/tmp/claude-0/-home-user-viran-prompt/cb198116-8bec-5130-afbb-4f1607772e2c/scratchpad/cohesion_cache")
SOCRATA = "https://cohesiondata.ec.europa.eu/resource/"
KOHESIO = "https://kohesio.ec.europa.eu/api/data/"
FUNDS = ("ERDF", "CF", "ESF+", "JTF")
UA = {"User-Agent": "drawdown-pipeline/1.0"}

# Organisation markers. Whole-word match on the casefolded, accent-stripped name.
ORG_WORDS = r"""
 sp z o o|spolka|spolka akcyjna|z ograniczona odpowiedzialnoscia|spoldzielnia|wspolnota mieszkaniowa|
 pogotowie|wyzsza szkola|s a|sa|spa|s p a|srl|s r l|scarl|sl|s l|slu|sau|ltd|limited|plc|llp|gmbh|ag|kg|e v|ev|ggmbh|eg|kgaa|
 bv|nv|vzw|asbl|sas|sarl|sasu|sem|spl|scop|ab|oy|oyj|as|asa|aps|a s|ou|uab|ab|sia|as|a s|s r o|sro|a s|d o o|doo|d d|
 kft|zrt|nyrt|bt|ead|ad|eood|ood|ae|ike|epe|sa|lda|cic|ipss|eurl|se|sca|scs|soc coop|cooperativa|cooperative|coop|
 gmina|miasto|powiat|wojewodztwo|starostwo|urzad|zarzad|zaklad|uniwersytet|politechnika|akademia|szpital|szkola|
 przedszkole|instytut|fundacja|stowarzyszenie|zwiazek|osrodek|biblioteka|muzeum|teatr|parafia|panstwowe|
 komunalne|wodociagi|generalna dyrekcja|agencja|ministerstwo|skarb panstwa|lasy panstwowe|
 comune|citta|provincia|regione|consorzio|azienda|ospedale|universita|istituto|scuola|fondazione|associazione|
 unione|camera|agenzia|ministero|ente|autorita|
 ayuntamiento|concello|ajuntament|diputacion|consell|cabildo|junta|gobierno|generalitat|xunta|consejeria|
 conselleria|departamento|universidad|universitat|hospital|instituto|fundacion|fundacio|asociacion|associacio|
 mancomunidad|consorcio|servicio|agencia|ministerio|organismo|autoridad|puerto|sociedad|empresa|entidad|
 municipio|municipal|camara|freguesia|junta de freguesia|associacao|fundacao|universidade|escola|agrupamento|
 commune|ville|departement|region|metropole|communaute|syndicat|universite|hopital|lycee|college|
 chambre|etablissement|agence|conseil|ministere|prefecture|
 stadt|gemeinde|landkreis|kreis|bezirk|land|freistaat|bundesland|verband|zweckverband|universitat|hochschule|
 klinikum|krankenhaus|schule|stiftung|verein|kammer|anstalt|amt|ministerium|landesamt|behorde|
 gemeente|provincie|waterschap|stichting|vereniging|hogeschool|ziekenhuis|
 obec|mesto|kraj|mestska cast|statutarni|univerzita|nemocnice|skola|spravа|sprava|urad|ustav|
 obcina|mestna|zavod|opcina|grad|zupanija|sveuciliste|bolnica|skola|
 savivaldybe|savivaldybes|administracija|universitetas|ligonine|mokykla|direkcija|agentura|
 novads|pasvaldiba|pilseta|universitate|slimnica|skola|agentura|
 vald|linn|vallavalitsus|linnavalitsus|ulikool|haigla|kool|amet|sihtasutus|
 kunta|kaupunki|kuntayhtyma|yliopisto|sairaala|koulu|saatio|yhdistys|virasto|
 kommun|region|landsting|universitet|hogskola|sjukhus|skola|stiftelse|forening|forbund|myndighet|verket|
 kommune|region|universitet|hospital|skole|fond|forening|styrelsen|
 onkormanyzat|varos|kozseg|megye|egyetem|korhaz|iskola|alapitvany|egyesulet|hivatal|tarsulas|
 primaria|municipiul|comuna|orasul|judetul|consiliul|universitatea|spitalul|scoala|liceul|fundatia|asociatia|
 agentia|ministerul|autoritatea|compania|regia|
 obshtina|oblast|universitet|bolnitsa|uchilishte|agentsia|ministerstvo|
 dimos|perifereia|panepistimio|nosokomeio|organismos|
 council|county|city|borough|university|college|school|trust|authority|agency|department|ministry|
 foundation|association|institute|society|board|commission|hospital|museum|library|port|
 municipality|government|parish|church|chamber|corporation
"""
ORG_RE = re.compile(r"\b(" + "|".join(sorted({w.strip() for w in ORG_WORDS.replace("\n", "|").split("|") if w.strip()},
                                              key=len, reverse=True)) + r")\b")
PERSON_RE = re.compile(r"anonymous|anonym|eraisik|private person|natural person|persona fisica|personne physique|"
                       r"osoba fizyczna|fyzicka osoba|privatperson|yksityishenkilo|beneficiario anonimo")


def _norm(s):
    import unicodedata
    s = s.translate(str.maketrans("łŁøØđĐıß", "lLoOdDis"))
    s = unicodedata.normalize("NFKD", s).casefold()
    s = "".join(ch for ch in s if not unicodedata.combining(ch))
    return re.sub(r"[^\w]+", " ", s).strip()


def org_name(name):
    """Return the name if it looks like an organisation, else None (natural persons, sole traders)."""
    if not isinstance(name, str) or not name.strip():
        return None
    name = name.replace("&QUOT;", '"').replace("&quot;", '"').replace("&AMP;", "&").replace("&amp;", "&").strip()
    n = _norm(name)
    if PERSON_RE.search(n) or re.search(r"\bs c\b|\bspolka cywilna\b|\bsp j\b|\bspolka jawna\b", n):
        return None
    # Single-word names are places (e.g. Polish 2014-20 municipalities listed as "Olsztyn"), not persons.
    return name if ORG_RE.search(n) or (" " not in n and len(n) > 2 and not n.isdigit()) else None


def get(url, timeout=120, tries=3):
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=timeout) as r:
                return r.read()
        except Exception:
            if i == tries - 1:
                raise
            time.sleep(3 * (i + 1))


def soql(dataset, **params):
    q = urllib.parse.urlencode({"$" + k: v for k, v in params.items()})
    return json.loads(get(f"{SOCRATA}{dataset}.json?{q}"))


def fetch_absorption():
    funds = ",".join(f"'{f}'" for f in FUNDS)
    rows = soql("3git-md5z",
                select="ms,cci,programme_short_title,fund,category_region_name,max(tod_cycle) as tod,"
                       "sum(eu_amount) as eu,sum(eueligible_costs_decided_selectednotional) as decided,"
                       "sum(euspendshare_eligexpendituredeclarednotional) as declared,sum(number_of_operations) as ops",
                where=f"is_latest_tod_cycle='Y' AND dimension_type='Intervention Field' AND fund in({funds}) AND ms!='TC'",
                group="ms,cci,programme_short_title,fund,category_region_name", limit=50000)
    iso = {"EL": "GR"}  # cohesiondata uses EU codes; output ISO 3166-1 alpha-2
    progs = [{"country": iso.get(r["ms"], r["ms"]), "cci": r["cci"], "programme": r.get("programme_short_title"), "fund": r["fund"],
              "category_region": r.get("category_region_name"), "as_of": r["tod"],
              "total_eu_eur": round(float(r.get("eu") or 0)), "decided_eu_eur": round(float(r.get("decided") or 0)),
              "declared_eu_eur": round(float(r.get("declared") or 0)), "operations": int(float(r.get("ops") or 0))}
             for r in rows]
    for p in progs:
        p["decided_share"] = round(p["decided_eu_eur"] / p["total_eu_eur"], 4) if p["total_eu_eur"] else None
        p["declared_share"] = round(p["declared_eu_eur"] / p["total_eu_eur"], 4) if p["total_eu_eur"] else None
    # Commission payments: latest year snapshot, one row per programme x fund x category of region.
    pay = soql("f9jb-cnjz", select="ms,fund,max(year) as y,sum(total_net_payments) as paid,"
                                   "sum(actual_plan_eu_amt_latest_adop) as plan",
               where=f"fund in({funds})",
               group="ms,fund,year", limit=50000)
    last = {}
    for r in pay:  # keep the latest year per ms x fund
        r["ms"] = iso.get(r["ms"], r["ms"])
        k = (r["ms"], r["fund"])
        if k not in last or r["y"] > last[k]["y"]:
            last[k] = r
    out = {}
    for p in progs:
        c = out.setdefault(p["country"], {"total_eu_eur": 0, "decided_eur": 0, "declared_eur": 0, "paid_eur": 0,
                                          "as_of": p["as_of"], "by_fund": {}})
        c["total_eu_eur"] += p["total_eu_eur"]
        c["decided_eur"] += p["decided_eu_eur"]
        c["declared_eur"] += p["declared_eu_eur"]
        c["as_of"] = max(c["as_of"], p["as_of"])
        f = c["by_fund"].setdefault(p["fund"], {"total_eu_eur": 0, "decided_eur": 0, "declared_eur": 0, "paid_eur": 0})
        f["total_eu_eur"] += p["total_eu_eur"]
        f["decided_eur"] += p["decided_eu_eur"]
        f["declared_eur"] += p["declared_eu_eur"]
    for (ms, fund), r in last.items():
        if ms in out:
            paid = round(float(r.get("paid") or 0))
            out[ms]["paid_eur"] += paid
            out[ms]["by_fund"].setdefault(fund, {"total_eu_eur": 0, "decided_eur": 0, "declared_eur": 0, "paid_eur": 0})
            out[ms]["by_fund"][fund]["paid_eur"] += paid
            out[ms]["paid_as_of_year"] = r["y"]
    for c in out.values():
        t = c["total_eu_eur"] or None
        c["decided_share"] = round(c["decided_eur"] / t, 4) if t else None
        c["declared_share"] = round(c["declared_eur"] / t, 4) if t else None
        c["paid_share"] = round(c["paid_eur"] / t, 4) if t else None
        c["as_of"] = f"{c['as_of'][:4]}-{c['as_of'][4:6]}"  # reporting cut-off (tod cycle) of the finance data
    meta = {"funds": list(FUNDS), "period": "2021-2027", "spend_deadline": "2029-12-31",
            "sources": {"planned/decided/declared": SOCRATA + "3git-md5z (is_latest_tod_cycle=Y, Intervention Field)",
                        "paid": SOCRATA + "f9jb-cnjz (Commission net payments, latest year)"},
            "fields": {"decided_eur": "EU share of eligible cost of selected operations",
                       "declared_eur": "EU share of eligible expenditure declared by beneficiaries to the MA",
                       "paid_eur": "Commission net payments to the Member State (pre-financing + interim)"}}
    return {"meta": meta, "countries": dict(sorted(out.items()))}, progs


def kohesio_files(period):
    key = {"2021-2027": "programmingPeriod20212027", "2014-2020": "programmingPeriod20142020"}[period]
    folders = json.loads(get(KOHESIO + key))["folders"]
    latest = next(f for f in folders if f.rstrip("/").endswith("latest"))
    files = json.loads(get(KOHESIO + latest.split("data/", 1)[1].rstrip("/")))["files"]
    return [f for f in files if f.endswith(".csv")]


def fetch_projects(periods, out_path):
    tmp = tempfile.mkdtemp(prefix="kohesio_", dir=CACHE_DIR)
    con = duckdb.connect()
    parts = []
    try:
        for period in periods:
            for f in kohesio_files(period):
                cc = os.path.basename(f).split("-")[0]
                csv = os.path.join(tmp, "in.csv")
                t0 = time.time()
                with urllib.request.urlopen(urllib.request.Request(
                        KOHESIO + "object?" + urllib.parse.urlencode({"id": f}), headers=UA), timeout=600) as r, \
                        open(csv, "wb") as w:
                    shutil.copyfileobj(r, w, 1 << 20)
                size = os.path.getsize(csv)
                pq = os.path.join(tmp, f"{period}_{cc}.parquet")
                src = csv.replace("'", "''")
                cols = {c for c in con.sql(f"SELECT * FROM read_csv('{src}', all_varchar=true, sample_size=-1) LIMIT 0").columns}
                nuts2 = "NUTS2_Code" if "NUTS2_Code" in cols else "NULL"
                nuts3 = "NUTS3_Code" if "NUTS3_Code" in cols else "NULL"
                ctry = "coalesce(CountryCode, '" + cc + "')" if "CountryCode" in cols else f"'{cc}'"
                con.sql(f"""
                    COPY (
                      SELECT Operation_Unique_Identifier op_id, '{period}' period,
                             {ctry} country,
                             Beneficiary_Name beneficiary_raw,
                             Beneficiary_Unique_Identifier beneficiary_id,
                             try_cast(Total_Eligible_Expenditure_amount AS DOUBLE) total_eur,
                             Total_Eligible_Expenditure_Currency currency,
                             try_cast(Project_EU_Budget AS DOUBLE) eu_eur,
                             try_strptime(Operation_Start_Date, '%d/%m/%Y')::DATE start,
                             try_strptime(Operation_End_Date, '%d/%m/%Y')::DATE "end",
                             Category_Of_Intervention category, Category_Label category_label,
                             Fund_Code fund, Programme_Code programme, {nuts2} nuts2, {nuts3} nuts3,
                             left(coalesce(Operation_Name_English, Operation_Name_Programme_Language), 200) name
                      FROM read_csv('{src}', all_varchar=true, sample_size=-1, ignore_errors=true)
                    ) TO '{pq}' (FORMAT parquet)""")
                os.remove(csv)
                names = [r[0] for r in con.sql(f"SELECT DISTINCT beneficiary_raw FROM '{pq}' WHERE beneficiary_raw IS NOT NULL").fetchall()]
                m = {"raw": names, "beneficiary": [org_name(x) for x in names]}  # personal-name filter, see top
                con.register("names_map", __import__("pandas").DataFrame(m))
                con.sql(f"""COPY (SELECT p.* EXCLUDE (beneficiary_raw), m.beneficiary FROM '{pq}' p
                                  LEFT JOIN names_map m ON p.beneficiary_raw = m.raw) TO '{pq}.tmp' (FORMAT parquet)""")
                con.unregister("names_map")
                os.replace(pq + ".tmp", pq)
                n = con.sql(f"SELECT count(*) FROM '{pq}'").fetchall()[0][0]
                print(f"  {period} {cc}: {n} ops, {size / 1e6:.0f} MB, {time.time() - t0:.0f}s", flush=True)
                parts.append(pq)
        files = ", ".join("'" + p + "'" for p in parts)
        con.sql(f"COPY (SELECT * FROM read_parquet([{files}], union_by_name=true)) TO '{out_path}' (FORMAT parquet)")
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--no-projects", action="store_true")
    ap.add_argument("--period", action="append", choices=["2021-2027", "2014-2020"])
    a = ap.parse_args()
    repo = os.path.realpath(os.path.join(os.path.dirname(__file__), "..", ".."))
    if os.path.realpath(CACHE_DIR).startswith(repo + os.sep):
        sys.exit("CACHE_DIR must be outside the repository")
    os.makedirs(CACHE_DIR, exist_ok=True)

    print("absorption (cohesiondata)...", flush=True)
    absorption, progs = fetch_absorption()
    with open(os.path.join(CACHE_DIR, "absorption.json"), "w") as w:
        json.dump(absorption, w, indent=1)
    with open(os.path.join(CACHE_DIR, "absorption_programmes.json"), "w") as w:
        json.dump(progs, w, indent=1)
    print(f"  {len(absorption['countries'])} countries, {len(progs)} programme x fund rows", flush=True)

    if not a.no_projects:
        print("projects (Kohesio bulk CSV)...", flush=True)
        fetch_projects(a.period or ["2021-2027", "2014-2020"], os.path.join(CACHE_DIR, "projects.parquet"))
        con = duckdb.connect()
        print(con.sql(f"""SELECT period, count(*) ops, count(beneficiary) named, round(sum(eu_eur)/1e9,1) eu_bn,
                                 count(DISTINCT country) countries
                          FROM '{os.path.join(CACHE_DIR, "projects.parquet")}' GROUP BY 1 ORDER BY 1"""))


if __name__ == "__main__":
    main()
