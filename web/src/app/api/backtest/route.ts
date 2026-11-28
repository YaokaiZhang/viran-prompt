import backtest from "@/data/backtest.json";

export const dynamic = "force-static";

/** GET /api/backtest: the rolling backtest, as measured. */
export function GET() {
  return Response.json(backtest);
}
