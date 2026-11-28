"""Tallinn case file: City of Tallinn construction calls on TED, Dec 2021 - Dec 2024 (open TED API, no key).

The only step that uses the network. If the API cannot be reached, build.py keeps the previous value.
These calls are not proven to be financed by the EIB loan: they are the purchases that a "follow the
loans" signal would have pointed at (same buyer, construction works, the 3 years after signature).
"""
import json
import re
import urllib.request

API = "https://api.ted.europa.eu/v3/notices/search"
CITY = re.compile(r"^(Tallinna (Linnavaraamet|Keskkonna- ja Kommunaalamet|Kommunaalamet|Transpordiamet|Haridusamet|"
                  r"Linnakantselei|Strateegiakeskus|Kultuuriamet|Sotsiaal- ja Tervishoiuamet|Linnamajanduse Ameti?)|"
                  r".+ Linnaosa Valitsus)$", re.I)
QUERY = ('buyer-city="Tallinn" AND publication-date>=20211223 AND publication-date<=20241231 '
         'AND notice-type IN (cn-standard cn-social) AND classification-cpv=45*')
DEFINITION = ("Calls for construction works (CPV 45) on TED by City of Tallinn bodies (city departments and district "
              "governments), published 23 Dec 2021 - 31 Dec 2024, from the open TED API. month = months since Dec 2021. "
              "Not proven to be EIB-financed.")


def fetch(timeout=60):
    out, page = [], 1
    while True:
        body = json.dumps({"query": QUERY, "fields": ["publication-number", "publication-date", "notice-title", "buyer-name"],
                           "limit": 250, "page": page}).encode()
        req = urllib.request.Request(API, data=body, headers={"Content-Type": "application/json"})
        with urllib.request.urlopen(req, timeout=timeout) as r:
            d = json.load(r)
        notices = d.get("notices", [])
        for n in notices:
            names = [x for v in (n.get("buyer-name") or {}).values() for x in v]
            city = [x for x in names if CITY.match(x.strip())]
            if not city:
                continue
            date = n["publication-date"][:10]
            y, m = int(date[:4]), int(date[5:7])
            title = (n.get("notice-title") or {}).get("eng") or next(iter((n.get("notice-title") or {"": ""}).values()))
            out.append({"month": (y - 2021) * 12 + (m - 12), "date": date,
                        "title": re.sub(r"^Estonia-Tallinn:\s*", "", title), "buyer": city[0],
                        "notice_ref": f"ted:EE:{n['publication-number']}",
                        "url": f"https://ted.europa.eu/en/notice/-/detail/{n['publication-number']}"})
        if len(notices) < 250 or page * 250 >= d.get("totalNoticeCount", 0):
            break
        page += 1
    return sorted(out, key=lambda x: x["date"])
