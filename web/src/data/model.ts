/**
 * The measured forecasting model: written by the pipeline to ./model.json.
 * Every number on /proof and in the story's proof chapter comes from here. A null means
 * "not measured" and is shown as a dash, never filled in.
 */
import modelJson from "./model.json";

export type Num = number | null;

export type MethodScore = {
  key: string;
  label: string;
  ap: Num;
  p_at_20: Num;
  p_at_100: Num;
  p_at_500: Num;
  recall_at_2000: Num;
  brier_skill: Num;
};

export type Tier = { key: "likely" | "watch"; threshold: number; precision: Num; recall: Num; flags_per_month: Num };
export type PrPoint = { threshold: number; precision: Num; recall: Num; flags: Num; fp: Num; fn: Num };
export type CalBin = { lo: number; hi: number; predicted: Num; observed: Num; n: Num };
export type Ablation = { key: string; label: string; ap: Num; ap_sporadic: Num };
export type Segment = { key: string; label: string; base_rate: Num; ap: Num; p_at_100: Num };
export type TestedSource = { key: string; label: string; verdict: string; detail: string };

export type ModelFile = {
  generated: string | null;
  trained_through: string | null;
  _definition: string;
  protocol: {
    archive: { cutoffs: string[]; scored_months: Num; pairs_per_month: Num; base_rate: Num; sampled: boolean | string | number | null; note: string };
    ted2026: { buyers: Num; cutoffs: string[]; ceiling: Num; note: string } | null;
  };
  features: { key: string; label: string; coef: number }[];
  intercept: Num;
  methods: { archive: MethodScore[]; ted2026: MethodScore[] | null };
  tiers: Tier[];
  pr_curve: PrPoint[];
  calibration: CalBin[];
  ablation: Ablation[];
  segments: Segment[];
  cold_start: { p_at_500: Num; ap: Num; base_rate: Num; verdict: string } | null;
  market: {
    wape_pair: Num;
    wape_country: Num;
    wape_country_seasonal: Num;
    forecast: { country: string; division: string; label: string; months: Record<string, number> }[];
  } | null;
  tested_sources: TestedSource[];
  dataset_labels: { coverage_share: Num; note: string } | null;
};

export const MODEL = modelJson as unknown as ModelFile;

/** True while the page still runs on the hand-made fixture instead of the pipeline's output. */
export const MODEL_IS_FIXTURE = /FIXTURE/i.test(MODEL._definition ?? "");

const MODEL_KEYS = ["model", "logreg", "lr", "logistic", "drawdown"];
/** Our model's row: a known key, else the first row. */
export const modelRow = (rows: MethodScore[] | null | undefined) =>
  rows?.find((r) => MODEL_KEYS.includes(r.key.toLowerCase())) ?? rows?.[0] ?? null;
/** The hand-written rules' row, if scored. */
export const rulesRow = (rows: MethodScore[] | null | undefined) => rows?.find((r) => /rule/i.test(r.key)) ?? null;

/** A tested source counts as found unless its verdict says otherwise. */
export const isFound = (verdict: string) => !/\b(not|no|none|null|negative|fail)/i.test(verdict) && /found|yes|positive|predictive|confirmed|works/i.test(verdict);
