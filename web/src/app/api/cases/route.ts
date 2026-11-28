import { REAL_CASES } from "@/data/real";

export const dynamic = "force-static";

/** GET /api/cases: real backtest outcomes (hits, false alarms, misses) with source notices. */
export function GET() {
  return Response.json({ definition: REAL_CASES._definition, count: REAL_CASES.cases.length, cases: REAL_CASES.cases });
}
