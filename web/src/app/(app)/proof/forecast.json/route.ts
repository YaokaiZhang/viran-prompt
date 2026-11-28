import { forecastSeal } from "@/lib/forecast";

export const dynamic = "force-static";

/** Serves the exact bytes that the seal hashes, so anyone can check: sha256sum forecast.json */
export function GET() {
  return new Response(forecastSeal().raw, { headers: { "content-type": "application/json; charset=utf-8" } });
}
