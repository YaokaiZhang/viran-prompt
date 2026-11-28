import { REAL_ALERTS } from "@/data/real";

export const dynamic = "force-static";

/** GET /api/stops: "don't bid" items (every award with a published bid count drew a single bid). */
export function GET() {
  const { generated_from, stops } = REAL_ALERTS;
  return Response.json({ generated_from, count: stops.length, stops });
}
