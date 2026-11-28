"""Load and normalise notices.parquet into one flat pandas table.

Never reads the `raw` column, and never selects officer names / emails / phones.
"""
import os
import re
import unicodedata

import duckdb
import pandas as pd

# CPV division (first 2 digits) -> plain English label (CPV 2008 divisions).
CPV_DIVISIONS = {
    "03": "Agricultural, farming & food raw materials", "09": "Fuels & energy", "14": "Mining & minerals",
    "15": "Food & beverages", "16": "Agricultural machinery", "18": "Clothing & footwear",
    "19": "Leather, textiles & plastics", "22": "Printed matter", "24": "Chemicals",
    "30": "Office & computing equipment", "31": "Electrical machinery & lighting",
    "32": "Radio, TV & telecom equipment", "33": "Medical equipment & pharmaceuticals",
    "34": "Transport equipment & vehicles", "35": "Security, fire & defence equipment",
    "37": "Musical, sport & leisure goods", "38": "Laboratory & precision equipment",
    "39": "Furniture & household goods", "41": "Water", "42": "Industrial machinery",
    "43": "Mining & construction machinery", "44": "Construction materials & structures",
    "45": "Construction work", "48": "Software packages", "50": "Repair & maintenance services",
    "51": "Installation services", "55": "Hotel, catering & restaurant services",
    "60": "Transport services", "63": "Logistics & travel services", "64": "Postal & telecom services",
    "65": "Utilities (energy, water distribution)", "66": "Financial & insurance services",
    "70": "Real estate services", "71": "Architecture & engineering services",
    "72": "IT services", "73": "Research & development", "75": "Public administration services",
    "76": "Oil & gas services", "77": "Agricultural, forestry & landscaping services",
    "79": "Business services (legal, marketing, staffing)", "80": "Education & training",
    "85": "Health & social services", "90": "Waste, sewage & cleaning services",
    "92": "Recreational, cultural & sporting services", "98": "Other community & personal services",
}

VEAT_SUBTYPES = {"25", "26", "27", "28"}  # eForms: voluntary ex-ante transparency = direct award, not a plan


def norm_name(s):
    if not isinstance(s, str):
        return None
    s = unicodedata.normalize("NFKD", s).casefold()
    s = "".join(ch for ch in s if not unicodedata.combining(ch))
    s = re.sub(r"[^\w]+", " ", s).strip()
    return s or None


def load(data_dir: str) -> pd.DataFrame:
    path = os.path.join(data_dir, "notices.parquet").replace("'", "''")
    con = duckdb.connect()
    n = con.sql(f"""
        SELECT tender_id::VARCHAR tid, notice_ref ref, notice_type t, published_at::DATE d, source, country,
               left(title, 200) title, buyer_name buyer, procedure_type pt,
               cpv_codes[1] cpv, nuts_codes[1] nuts, value, currency, url,
               json_extract_string(ted_fields, '$.notice_subtype') sub,
               coalesce(ted_fields LIKE '%"eu-funds"%', false) eu_funds,
               ted_fields IS NOT NULL has_ted_fields,
               try_cast(json_extract_string(ted_fields, '$.renewal_max[0]') AS INT) renewal_max,
               list_max(list_transform(lots, lambda x: coalesce(x.contract_end,
                        x.contract_start + to_days(x.contract_duration_days::INT)))) lot_end,
               list_max(list_transform(awards, lambda x: x.awarded_at)) awarded_at,
               list_max(list_transform(lots, lambda x: x.contract_duration_days)) dur,
               try_cast(left(json_extract_string(ted_fields, '$.duration_end[0]'), 10) AS DATE) ted_end,
               list_max(list_transform(awards, lambda x: x.tenders_received)) bids,
               list_filter(list_distinct(list_transform(awards, lambda x: x.company)), lambda c: c IS NOT NULL) winners,
               list_sum(list_transform(awards, lambda x: CASE WHEN x.currency = 'EUR' OR x.currency IS NULL THEN x.value END)) award_value
        FROM '{path}'
        WHERE notice_type IS NOT NULL AND published_at IS NOT NULL
    """).df()
    n["d"] = pd.to_datetime(n["d"])
    for col in ["lot_end", "awarded_at", "ted_end"]:
        n[col] = pd.to_datetime(n[col], errors="coerce")
    n["bkey"] = n["country"] + "|" + n["buyer"].map(norm_name)
    n["dv"] = n["cpv"].str[:2]
    n["grp"] = n["cpv"].str[:3]
    n["n2"] = n["nuts"].where(n["nuts"].str.len() >= 4).str[:4]
    # contract end: lot end -> TED duration_end -> award date + duration
    n["end"] = n["lot_end"].fillna(n["ted_end"])
    m = n["end"].isna() & n["dur"].notna() & n["awarded_at"].notna()
    n.loc[m, "end"] = n.loc[m, "awarded_at"] + pd.to_timedelta(n.loc[m, "dur"], unit="D")
    bad = (n["end"] < pd.Timestamp("2000-01-01")) | (n["end"] > pd.Timestamp("2040-01-01"))
    n.loc[bad, "end"] = pd.NaT
    veat = n["t"].eq("prior_info") & (n["pt"].eq("direct_award") | n["sub"].isin(VEAT_SUBTYPES))
    n["pin"] = n["t"].eq("prior_info") & ~veat
    n["winners"] = n["winners"].map(lambda w: [] if w is None or w is pd.NA else list(w))
    return n.sort_values(["d", "ref"]).reset_index(drop=True)


def tender_calls(n: pd.DataFrame) -> pd.DataFrame:
    """One row per tender: its first competition (call) notice."""
    c = n[n["t"] == "competition"].sort_values(["d", "ref"])
    return c.drop_duplicates("tid", keep="first").reset_index(drop=True)


def load_raw_count(data_dir: str) -> dict:
    path = os.path.join(data_dir, "notices.parquet").replace("'", "''")
    dpath = os.path.join(data_dir, "documents.parquet").replace("'", "''")
    con = duckdb.connect()
    a = con.sql(f"SELECT count(*), count(DISTINCT tender_id), count(DISTINCT country) FROM '{path}'").fetchall()[0]
    out = {"notices": a[0], "tenders": a[1], "countries": a[2]}
    if os.path.exists(os.path.join(data_dir, "documents.parquet")):
        b = con.sql(f"SELECT count(*), count(DISTINCT tender_id) FROM (SELECT tender_id FROM '{dpath}')").fetchall()[0]
        out.update({"documents": b[0], "tenders_with_documents": b[1]})
    return out
