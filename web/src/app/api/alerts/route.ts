import { REAL_ALERTS } from "@/data/real";

export const dynamic = "force-static";

/** GET /api/alerts: forward alerts (Dec 2026 on), ranked, each with its score terms and evidence. */
export function GET() {
  const { generated_from, window_start, horizon_end, _definition, alerts } = REAL_ALERTS;
  return Response.json({ generated_from, window_start, horizon_end, definition: _definition, count: alerts.length, alerts });
}
