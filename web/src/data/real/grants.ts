/** Grant -> tender (Polish PIS / RPOZ grants vs BZP notices), written by web/pipeline/export_grants.py. */
import grantsJson from "./grants.json";

export interface GrantWindow { label: string; from: number; to: number; real: number; placebo: number }
export interface GrantEdition { edition: string; name: string; projects: number; real_12m: number; placebo_12m: number; url: string }
export interface GrantCurvePoint { k: number; real: number; placebo: number; exposure: number }
export interface GrantExample {
  gmina: string;
  voivodeship: string;
  edition: string;
  award_date: string;
  amount_pln: number;
  project: string;
  notice_title: string;
  notice_date: string;
  lag_months: number;
  score: number;
  notice_number: string | null;
  notice_id: string | null;
}
export interface GrantsFile {
  _definition: string;
  source: {
    grants: { name: string; urls: { edition: string; url: string }[] };
    notices: { name: string; url: string; notice_url_pattern: string; notice_pdf_pattern: string };
  };
  as_of: string;
  period: { grants: string; notices: string };
  headline: {
    within_6m: number;
    within_12m: number;
    within_18m: number;
    placebo_12m: number;
    placebo_18m: number;
    before_12m: number;
    median_lag_months: number;
    lag_iqr: [number, number];
    peak_month: number;
    works_share: number;
    gminas_matched: number;
    gminas_total: number;
    projects_scored: number;
    bzp_notices: number;
    any_works_call_12m: number;
  };
  windows: GrantWindow[];
  by_edition: GrantEdition[];
  curve: GrantCurvePoint[];
  examples: GrantExample[];
  notes: string[];
}

export const REAL_GRANTS = grantsJson as unknown as GrantsFile;

/** Official BZP notice PDF (verified link), or null when the notice id is unknown. */
export const bzpNoticeUrl = (e: GrantExample) =>
  e.notice_id ? REAL_GRANTS.source.notices.notice_pdf_pattern.replace("{notice_id}", e.notice_id) : null;
