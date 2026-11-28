import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";

/** The mock forecast file and its real SHA-256 (computed at build time on the server). */
export function forecastSeal() {
  const raw = readFileSync(path.join(process.cwd(), "src/data/forecast.json"), "utf8");
  const hash = createHash("sha256").update(raw).digest("hex");
  const json = JSON.parse(raw) as { frozen_at: string; forecasts: unknown[] };
  const d = new Date(json.frozen_at);
  const frozen = d.toISOString().slice(0, 10);
  return { raw, hash, frozen, count: json.forecasts.length };
}
