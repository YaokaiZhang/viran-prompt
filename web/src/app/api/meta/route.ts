import { REAL_META } from "@/data/real";

export const dynamic = "force-static";

/** GET /api/meta: dataset counts, rule definitions, learned weights and caveats. */
export function GET() {
  return Response.json(REAL_META);
}
