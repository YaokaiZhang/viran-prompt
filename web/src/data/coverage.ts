/**
 * Coverage diagnostic: the model scored only on calls our sources could have hinted at.
 * Written by web/pipeline/coverage_eval.py to ./coverage.json. The headline numbers stay in model.json;
 * these are a side check and must never be shown as the main result.
 */
import coverageJson from "./coverage.json";
import type { Num, PrPoint, Tier } from "./model";

export type CoverageUniverseKey = "full" | "strict" | "loose";

export type CoverageUniverse = {
  calls: number;
  covered_calls: number;
  share_covered: Num;
  call_tenders: number;
  covered_call_tenders: number;
  share_covered_tenders: Num;
  candidate_rows: number;
  ap: Num;
  p_at_20: Num;
  p_at_100: Num;
  p_at_500: Num;
  recall_at_2000: Num;
  ap_all_positives: Num;
  ceiling: Num;
  tiers: Tier[];
  pr_curve: PrPoint[];
};

export type CoverageProtocol = {
  cutoffs: string[];
  scored_months: number;
  universes: Record<CoverageUniverseKey, CoverageUniverse>;
  candidates_not_covered: { strict: number; loose: number; of: number };
  covered_outside_candidates: number;
};

export type CoverageFile = {
  generated: string | null;
  _definition: string;
  limits: string;
  protocols: { archive: CoverageProtocol; ted2026: CoverageProtocol | null };
};

export const COVERAGE = coverageJson as unknown as CoverageFile;
