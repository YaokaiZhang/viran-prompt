import { REAL_ALERTS } from "@/data/real";

export const dynamic = "force-static";

/** GET /api/stops: "don't bid" items (a strong incumbent: one supplier won >= 2/3 of the single-bid awards). */
export function GET() {
  const { generated_from, stops } = REAL_ALERTS;
  return Response.json({ generated_from, count: stops.length, stops });
}
