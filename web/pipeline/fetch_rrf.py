"""Fetch per-member-state Recovery and Resilience Facility (RRF) progress.

Source: the European Commission's Recovery and Resilience Scoreboard
(https://ec.europa.eu/economy_finance/recovery-and-resilience-scoreboard/). The
scoreboard has no static CSV; its pages query a public, anonymous Qlik Sense
app over the Qlik Engine JSON-RPC websocket. This script opens that same app
(anonymous session, no account) and asks it for per-country aggregates.

Writes only under CACHE_DIR (env), never into the repo:
  $CACHE_DIR/raw_countries.json   raw per-country hypercube rows
  $CACHE_DIR/raw_requests.json    raw payment-request rows
  $CACHE_DIR/rrf.json             cleaned per-country table (see SCHEMA below)

Needs: pip install websocket-client  (only this script needs it)

rrf.json schema:
{
  "as_of": "YYYY-MM-DD",          # scoreboard data refresh date (Max([Load Date]))
  "fetched_at": "YYYY-MM-DDTHH:MM:SSZ",
  "source_url": str,
  "notes": [str],
  "countries": {
    "<ISO2>": {                     # ISO 3166-1 alpha-2 (Greece = GR; eu_code keeps EL)
      "name", "eu_code",
      "allocation_eur",            # grants + loans allocated (Grant/Loan Country Forecast)
      "allocation_grants_eur", "allocation_loans_eur",
      "disbursed_eur",             # net cumulative payments incl. pre-financing (Sum(Payment))
      "disbursed_grants_eur", "disbursed_loans_eur",
      "disbursed_share",           # disbursed / allocation, 0..1
      "milestones_fulfilled",      # milestones+targets assessed 'Fulfilled'
      "milestones_total",          # all milestones+targets in the plan
      "fulfilled_share",           # 0..1
      "milestones_not_fulfilled",  # assessed 'Not Fulfilled' or 'Suspended'
      "payment_requests_submitted", "payment_requests_paid",
      "payment_requests_pending",  # submitted, not yet paid
      "pending_requested_eur",     # amount asked in pending requests
      "last_payment_date",         # YYYY-MM-DD or null
      "as_of", "source_url"
    }
  }
}
"""
import datetime as dt
import json
import os
import random
import urllib.parse
import urllib.request
import http.cookiejar

import websocket  # websocket-client

CACHE_DIR = os.environ.get(
    "CACHE_DIR",
    "/tmp/claude-0/-home-user-viran-prompt/cb198116-8bec-5130-afbb-4f1607772e2c/scratchpad/rrf_cache",
)
SOURCE_URL = "https://ec.europa.eu/economy_finance/recovery-and-resilience-scoreboard/"
SERVER = "https://dashboard.tech.ec.europa.eu/qs_digit_dashboard_mt/public"
APP_ID = "67047f98-760d-49e0-b6a9-31b7b2a66fb1"  # from the scoreboard's scripts/qlik_engine_api.js
UA = "Mozilla/5.0 (compatible; open-data-pipeline)"
EU_TO_ISO = {"EL": "GR"}


class Qlik:
    def __init__(self):
        jar = http.cookiejar.CookieJar()
        opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
        opener.addheaders = [("User-Agent", UA)]
        opener.open(SERVER + "/hub", timeout=60).read()  # anonymous session cookie
        xrf = "".join(random.choice("0123456789ABCDEF") for _ in range(16))
        req = urllib.request.Request(f"{SERVER}/qps/csrftoken?xrfkey={xrf}", headers={"X-Qlik-Xrfkey": xrf})
        token = opener.open(req, timeout=60).headers.get("qlik-csrf-token") or ""
        cookie = "; ".join(f"{c.name}={c.value}" for c in jar)
        url = (SERVER.replace("https://", "wss://") + f"/app/{APP_ID}/engineData?qlik-csrf-token="
               + urllib.parse.quote(token))
        kw = {}
        proxy = os.environ.get("HTTPS_PROXY") or os.environ.get("https_proxy")
        if proxy:
            p = urllib.parse.urlparse(proxy)
            kw.update(http_proxy_host=p.hostname, http_proxy_port=p.port, proxy_type="http")
        ca = os.environ.get("SSL_CERT_FILE") or os.environ.get("REQUESTS_CA_BUNDLE")
        if ca:
            kw["sslopt"] = {"ca_certs": ca}
        self.ws = websocket.create_connection(url, header=[f"User-Agent: {UA}"], cookie=cookie,
                                              origin="https://ec.europa.eu", timeout=120, **kw)
        self.i = 0
        self.doc = self.call("OpenDoc", -1, APP_ID)["qReturn"]["qHandle"]

    def call(self, method, handle, *params):
        self.i += 1
        self.ws.send(json.dumps({"jsonrpc": "2.0", "id": self.i, "method": method,
                                 "handle": handle, "params": list(params)}))
        while True:
            m = json.loads(self.ws.recv())
            if m.get("id") == self.i:
                if "error" in m:
                    raise RuntimeError(f"{method}: {m['error']}")
                return m["result"]

    def cube(self, dims, measures, height=2000):
        """Return rows as lists of {'n': number|None, 't': text}."""
        width = len(dims) + len(measures)
        height = min(height, 10000 // width)  # Qlik caps one data page at 10,000 cells
        d = {"qInfo": {"qType": "rrf"}, "qHyperCubeDef": {
            "qDimensions": [{"qDef": {"qFieldDefs": [x]}} for x in dims],
            "qMeasures": [{"qDef": {"qDef": m}} for m in measures],
            "qSuppressZero": False, "qSuppressMissing": False,
            "qInitialDataFetch": [{"qTop": 0, "qLeft": 0, "qWidth": width, "qHeight": height}]}}
        h = self.call("CreateSessionObject", self.doc, d)["qReturn"]["qHandle"]
        hc = self.call("GetLayout", h)["qLayout"]["qHyperCube"]
        assert hc["qSize"]["qcy"] <= height, "hypercube truncated"
        out = []
        for page in hc["qDataPages"]:
            for row in page["qMatrix"]:
                out.append([{"n": None if c.get("qNum") in (None, "NaN") else c["qNum"], "t": c.get("qText")}
                            for c in row])
        return out


def qdate(serial):
    """Qlik date serial (days since 1899-12-30) -> ISO date."""
    if serial is None:
        return None
    return (dt.date(1899, 12, 30) + dt.timedelta(days=int(serial))).isoformat()


COUNTRY_MEASURES = [
    "Sum([Grant Country Forecast])",
    "Sum([Loan Country Forecast])",
    "Sum(Payment)",
    "Sum([Paid Grant])",
    "Sum([Paid Loan])",
    "Max([Payment Date])",
    "Count({<[Assessment Status]={'Fulfilled'}>} distinct [%Milestone_ID])",
    "Count({<[Assessment Status]={'Not Fulfilled','Suspended'}>} distinct [%Milestone_ID])",
    "Count(distinct [%Milestone_ID])",
]


def main():
    os.makedirs(CACHE_DIR, exist_ok=True)
    q = Qlik()
    load_date = q.cube([], ["Max([Load Date])"])[0][0]["n"]
    countries = q.cube(["Country", "Country Code"], COUNTRY_MEASURES)
    requests = q.cube(["Payment Request Country", "Request Status", "Request Date", "Actual Payment Date"],
                      ["Sum([Requested Amount])"], 5000)
    q.ws.close()
    with open(os.path.join(CACHE_DIR, "raw_countries.json"), "w") as f:
        json.dump({"measures": COUNTRY_MEASURES, "rows": countries}, f)
    with open(os.path.join(CACHE_DIR, "raw_requests.json"), "w") as f:
        json.dump(requests, f)

    as_of = qdate(load_date)
    req_by = {}
    for name, status, rdate, paid, amount in requests:
        if rdate["n"] is None:  # placeholder rows (no request)
            continue
        r = req_by.setdefault(name["t"], {"submitted": 0, "paid": 0, "pending_eur": 0.0})
        r["submitted"] += 1
        if status["t"] == "Paid" or paid["n"] is not None:
            r["paid"] += 1
        else:
            r["pending_eur"] += amount["n"] or 0.0

    out = {}
    for row in countries:
        name, code = row[0]["t"], row[1]["t"]
        if not code or code == "-":
            continue
        g, l, paid, pg, pl, last, ful, notful, tot = [c["n"] or 0 for c in row[2:]]
        alloc = g + l
        r = req_by.get(name, {"submitted": 0, "paid": 0, "pending_eur": 0.0})
        iso = EU_TO_ISO.get(code, code)
        out[iso] = {
            "name": name, "eu_code": code,
            "allocation_eur": round(alloc), "allocation_grants_eur": round(g), "allocation_loans_eur": round(l),
            "disbursed_eur": round(paid), "disbursed_grants_eur": round(pg), "disbursed_loans_eur": round(pl),
            "disbursed_share": round(paid / alloc, 4) if alloc else None,
            "milestones_fulfilled": int(ful), "milestones_total": int(tot),
            "fulfilled_share": round(ful / tot, 4) if tot else None,
            "milestones_not_fulfilled": int(notful),
            "payment_requests_submitted": r["submitted"], "payment_requests_paid": r["paid"],
            "payment_requests_pending": r["submitted"] - r["paid"],
            "pending_requested_eur": round(r["pending_eur"]),
            "last_payment_date": qdate(row[7]["n"]),
            "as_of": as_of, "source_url": SOURCE_URL,
        }
    doc = {
        "as_of": as_of,
        "fetched_at": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "source_url": SOURCE_URL,
        "notes": [
            "Read from the public Qlik app behind the Recovery and Resilience Scoreboard (anonymous session).",
            "allocation = grants + loans allocated (scoreboard 'Grant/Loan Country Forecast').",
            "disbursed = net cumulative payments including pre-financing (scoreboard Sum(Payment)).",
            "milestones count milestones and targets together, including REPowerEU chapters.",
        ],
        "countries": dict(sorted(out.items())),
    }
    path = os.path.join(CACHE_DIR, "rrf.json")
    with open(path, "w") as f:
        json.dump(doc, f, indent=1)
    print(f"wrote {path}: {len(out)} countries, as_of {as_of}")
    for k, v in sorted(out.items(), key=lambda kv: kv[1]["disbursed_share"] or 0):
        print(f"{k}  paid {v['disbursed_share']*100:5.1f}%  milestones {v['fulfilled_share']*100:5.1f}%  "
              f"({v['milestones_fulfilled']}/{v['milestones_total']})  pending req {v['payment_requests_pending']}"
              f"  last pay {v['last_payment_date']}")


if __name__ == "__main__":
    main()
