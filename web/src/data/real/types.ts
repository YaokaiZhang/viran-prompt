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

/** One plain-English reason behind a model score. weight = its contribution to the log-odds (coef x standardised value). */
export type Reason = { text: string; weight: number };

export type Tier = "likely" | "watch";

export type Alert = {
  id: string; // "A001"
  rank: number;
  buyer: string;
  buyer_slug: string; // key into buyers.json
  country: string; // ISO-2 (EL = Greece, INTL = EU institutions)
  cpv_division: string; // 2 digits
  cpv_group: string | null; // 3 digits
  cpv_label: string; // plain label of the division
  window: { from: string; to: string }; // the 3 months around peak_month
  probability: number; // model: chance of a call in peak_month (= p_month[peak_month])
  /** Model output (method "model"). Absent only in the rule-based fallback build. */
  tier?: Tier; // likely: probability >= 0.5, watch: >= 0.2
  peak_month?: string; // "YYYY-MM", month with the highest chance
  p_month?: Record<string, number>; // chance of at least one call in each of the next 9 months
  p_window_3m?: number; // chance of at least one call in `window` (separate 3-month model)
  reasons?: Reason[]; // top 3 reasons, biggest first
  evidence_refs?: string[]; // notice refs behind the reasons
  score_terms: ScoreTerm[]; // rule-based fallback only (empty for the model)
  rules: RuleKey[]; // old rules that also fire in the window: evidence only, not part of the model score
  value: number | null;
  currency: string | null;
  last_award_bids: number | null; // bids on the buyer's last award in this division, if published
  last_award_winner: string | null;
  evidence: Evidence[];
  /** Polish buyers only: the pair's item in the buyer's published annual procurement plan (e-Zamówienia), from plan
   * versions published before the cut-off. in_score: the plan features are part of the score and this is a top reason;
   * otherwise it is a plain fact shown as evidence. */
  plan?: { text: string; notice_ref: string; date: string; url: string; in_score: boolean };
};

/** "Don't bid" item: a strong incumbent (one supplier won >= 2/3 of this cell's awards, each with a single bid). */
export type Stop = {
  id: string; // "S001"
  kind: "strong_incumbent";
  buyer: string;
  buyer_slug: string;
  country: string;
  cpv_division: string;
  cpv_group: string;
  cpv_label: string;
  reason: string;
  awards_counted: number;
  incumbent_wins: number; // awards won by the most frequent winner
  incumbent: string | null; // null when the name may be a natural person
  evidence: Evidence[];
};

export type AlertsFile = {
  method?: "model";
  generated_from: string;
  window_start: string;
  horizon_end: string;
  _definition: string;
  alerts: Alert[];
  stops: Stop[];
};

export type CaseTender = { date: string; title: string | null; notice_ref: string; url: string | null; value: number | null; currency: string | null };

export type Case = {
  id: string; // H01.. hits, F01.. false alarms, M01.. misses
  outcome: "hit" | "false_alarm" | "missed";
  reasons?: Reason[]; // model: top reasons at the cut-off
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
  /** The forecasting model (predict.py): per-lead coefficients so any score can be recomputed by hand. */
  model?: {
    method: string;
    features: { key: string; label: string }[];
    leads: Record<string, ModelParams>; // "0".."8": months from the cut-off to the target month
    window_models_3m: Record<string, ModelParams>;
    production_cutoff: string;
    tiers: Record<string, number>;
    tier_pairs: Record<string, number>;
    market_note: string;
  };
  sources?: Record<string, unknown>;
};

export type ModelParams = { mu: number[]; sd: number[]; coef: number[]; intercept: number; n_train: number; base_rate: number; cutoffs: string[] };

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

/**
 * EU money cycle: EU-funded share of all TED calls per quarter and member state, 2019 -> now
 * (web/pipeline/export_money.py; TED CSV bulk files to 2023-Q3, TED search API from 2024). Shares are 0..1.
 */
export type EuCycleQuarter = { q: string; eu: number; all: number; share: number | null; src: "legacy" | "eforms"; partial?: true };
export type EuEffect = { label: string; ratio: number; lo: number; hi: number; n: number; eu_before: number; eu_after: number; codes?: string[] };
export type EuCycleFile = {
  _definition: string;
  source: { name: string; url: string; api: string };
  as_of: string;
  partial_quarter: { q: string; days: string; same_days_prior_year: { q: string; eu: number; all: number; share: number } };
  countries: Record<string, EuCycleQuarter[]>;
  eu_total: EuCycleQuarter[];
  events: { date: string; label: string }[];
  effects: {
    _definition: string;
    ramp_2025_vs_2024: EuEffect;
    ramp_cohesion_countries: EuEffect;
    cliff_octnov_2026_vs_2025: EuEffect;
    cliff_q23_2026_vs_2025: EuEffect;
    cliff_rrf_heavy: EuEffect;
    closure_2014_20: EuEffect;
    groups: { _definition: string; cohesion_dominated: string[]; rrf_heavy: string[] };
  };
  quirks: string[];
};
/** EU-funded vs other lots, percentage points within comparable cells (export_money.py, TED award notices 2019-2023). */
export type EuPp = { pp: number; lo: number; hi: number; base: number; eu_lots: number; cells: number };
export type EuProfileFile = {
  _definition: string;
  source: { name: string; url: string };
  period: string;
  as_of: string;
  effects: { _definition: string } & Record<"all" | "works" | "supplies" | "services", { single_bid: EuPp; fail: EuPp }>;
  cell_columns: string[];
  /** [cc, dv, toc, eu_lots, other_lots, single_bid_eu, single_bid_other, fail_eu, fail_other] */
  cells: [string, string, string, number, number, number | null, number | null, number | null, number | null][];
  caveats: string[];
};
