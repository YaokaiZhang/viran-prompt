import { REAL_ALERTS, REAL_BUYERS, REAL_CASES } from "@/data/real";

export const dynamicParams = false;

export function generateStaticParams() {
  return Object.keys(REAL_BUYERS).map((slug) => ({ slug }));
}

/** GET /api/buyers/:slug: one buyer's notice timeline plus its alerts, stops and cases (expanded). */
export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const b = REAL_BUYERS[slug];
  if (!b) return Response.json({ error: "Unknown buyer" }, { status: 404 });
  return Response.json({
    slug,
    ...b,
    alerts: REAL_ALERTS.alerts.filter((a) => b.alerts.includes(a.id)),
    stops: REAL_ALERTS.stops.filter((s) => b.stops.includes(s.id)),
    cases: REAL_CASES.cases.filter((c) => b.cases.includes(c.id)),
  });
}
