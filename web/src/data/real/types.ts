/**
 * Types for the REAL data written by web/pipeline/build.py (do not edit the JSON by hand).
 * Dates are "YYYY-MM-DD", months "YYYY-MM". Values are as published (currency may not be EUR).
 * No personal data: buyer organisations, winning companies, titles, CPV, refs and URLs only.
 */

export type RuleKey = "PIN" | "RELAUNCH" | "EXPIRY" | "CADENCE" | "NEIGHBOUR";

/** One public notice that justifies a prediction. Always published before the prediction was made. */
export type Evidence = { date: string; notice_ref: string; url: string | null; what: string };

/** One additive term of a score: the rule that fired and its learned weight (its measured monthly hit rate). */
export type ScoreTerm = { rule: RuleKey; label: string; weight: number };

export type Alert = {
  id: string; // "A001"
  rank: number;
  buyer: string;
  buyer_slug: string; // key into buyers.json
  country: string; // ISO-2 (EL = Greece, INTL = EU institutions)
  cpv_division: string; // 2 digits
  cpv_group: string | null; // 3 digits
  cpv_label: string; // plain label of the division
  window: { from: string; to: string }; // predicted publication window (months)
  probability: number; // = sum of score_terms[].weight, capped at 0.95; chance of a call in a given month of the window
  score_terms: ScoreTerm[];
  rules: RuleKey[];
  value: number | null;
  currency: string | null;
  last_award_bids: number | null; // bids on the buyer's last award in this division, if published
  last_award_winner: string | null;
  evidence: Evidence[];
};

/** "Don't bid" item: every award with a published bid count in this cell drew a single bid. */
export type Stop = {
  id: string; // "S001"
  kind: "single_bid_cell";
  buyer: string;
  buyer_slug: string;
  country: string;
  cpv_division: string;
  cpv_group: string;
  cpv_label: string;
  reason: string;
  awards_counted: number;
  incumbent: string | null;
  evidence: Evidence[];
};

export type AlertsFile = {
  generated_from: string;
  window_start: string;
  horizon_end: string;
  _definition: string;
  alerts: Alert[];
  stops: Stop[];
};

export type CaseTender = { date: string; title: string | null; notice_ref: string; url: string | null; value: number | null; currency: string | null };

export type Case = {
  id: string; // H01.. hits, M01.. misses
  outcome: "hit" | "false_alarm" | "missed";
  buyer: string;
  buyer_slug: string;
  country: string;
  cpv_division: string;
  cpv_label: string;
  rules: RuleKey[];
  cutoff: string; // backtest cut-off at which the flag was (or was not) raised
  probability: number | null;
  /** hit only: the public signal ("signal public on date X") */
  signal: { date: string; rule: RuleKey; notice_ref: string; title: string | null; url: string | null } | null;
  title_overlap?: number; // hit only: word overlap between signal and call titles (used to pick showcase cases)
  predicted_window: { from: string; to: string } | null;
  /** hit / missed: the call that came ("tender came on date Y") */
  tender: CaseTender | null;
  lead_days: number | null; // tender.date - signal.date
  lead_days_from_cutoff: number | null; // tender.date - cutoff (always >= ~90 for hits)
  evidence: Evidence[];
  summary: string;
};

export type CasesFile = { _definition: string; cases: Case[] };

export type BuyerNotice = {
  date: string;
  type: "prior_info" | "competition" | "award" | "modification" | "cancellation";
  title: string | null;
  cpv: string | null;
  value: number | null;
  currency: string | null;
  notice_ref: string;
  url: string | null;
};

export type Buyer = {
  name: string;
  country: string;
  notice_count: number;
  notices: BuyerNotice[]; // latest 40, oldest first
  alerts: string[];
  stops: string[];
  cases: string[];
};

export type BuyersFile = Record<string, Buyer>;

export type CliffMonth = { month: string; calls: number; eu_funded: number; eu_share: number; rrf_mentions: number };
export type CliffFile = {
  _definition: string;
  note: string;
  months: string[];
  total: CliffMonth[];
  countries: { country: string; eu_funded_total: number; calls_total: number; monthly: Omit<CliffMonth, "eu_share">[] }[];
};

export type RuleMeta = {
  key: RuleKey;
  name: string;
  logic: string; // the one-line rule
  window: string;
  stats: Record<string, number | null>; // empirical, descriptive (full data) + backtest_flags/hits/precision
  weight: number; // learned weight used for alerts
  on: boolean; // false = switched off by learning (worse than the naive baseline)
  weight_hits: number;
  weight_flags: number;
};

export type MetaFile = {
  generated: string;
  dataset: {
    notices: number; tenders: number; countries: number; documents?: number; tenders_with_documents?: number;
    dated_notices: number; tenders_with_call: number; first_published: string; last_published: string; ted_from: string;
    notice_types: Record<string, number>;
  };
  rules: RuleMeta[];
  baseline_hit_rate: number;
  documents_rule: string;
  caveats: string[];
  counts: { alerts: number; stops: number; cases: number; buyers: number };
};

/**
 * EU Recovery and Resilience Facility progress per member state (web/pipeline/export_rrf.py,
 * from the Commission's Recovery and Resilience Scoreboard). Public aggregates only.
 * Country codes follow TED / cliff.json (EU codes: Greece = EL). Shares are 0..1.
 */
export type RrfCountry = {
  code: string;
  name: string;
  allocation_eur: number; // grants + loans
  disbursed_eur: number; // net payments incl. pre-financing
  disbursed_share: number;
  milestones_fulfilled: number; // milestones + targets assessed fulfilled
  milestones_total: number;
  fulfilled_share: number;
  pending_requests: number; // payment requests submitted, not yet paid
  pending_requested_eur: number;
  last_payment_date: string | null;
  ted_calls: number | null; // this dataset's TED calls since Dec 2025 (null = none in the sample)
  ted_eu_funded: number | null;
  ted_eu_share: number | null;
};
export type RrfGroupMonth = { month: string; calls: number; eu_funded: number; eu_share: number | null };
export type RrfFile = {
  _definition: string;
  as_of: string;
  source: { name: string; url: string };
  eu: {
    allocation_eur: number; disbursed_eur: number; disbursed_share: number; unpaid_eur: number;
    milestones_fulfilled: number; milestones_total: number; fulfilled_share: number;
  };
  ted_link: {
    _definition: string;
    min_calls: number;
    countries: number; // countries in the correlation
    r: number | null; // Pearson r: share paid vs EU-funded share of TED calls
    behind_codes: string[]; // paid share below the EU-wide share
    behind_monthly: RrfGroupMonth[];
    rest_monthly: RrfGroupMonth[];
  };
  countries: RrfCountry[]; // sorted: furthest behind first
};
