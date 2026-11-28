/** Real data from web/pipeline/build.py (rrf.json: export_rrf.py). The backtest itself lives in ../backtest.json. */
import alertsJson from "./alerts.json";
import casesJson from "./cases.json";
import buyersJson from "./buyers.json";
import cliffJson from "./cliff.json";
import metaJson from "./meta.json";
import rrfJson from "./rrf.json";
import type { AlertsFile, BuyersFile, CasesFile, CliffFile, MetaFile, RrfFile } from "./types";

export * from "./types";

export const REAL_ALERTS = alertsJson as unknown as AlertsFile;
export const REAL_CASES = casesJson as unknown as CasesFile;
export const REAL_BUYERS = buyersJson as unknown as BuyersFile;
export const REAL_CLIFF = cliffJson as unknown as CliffFile;
export const REAL_META = metaJson as unknown as MetaFile;
/** RRF scoreboard figures, written by web/pipeline/export_rrf.py. */
export const REAL_RRF = rrfJson as unknown as RrfFile;
import euCycleJson from "./eu_cycle.json";
import euProfileJson from "./eu_profile.json";
import type { EuCycleFile, EuProfileFile } from "./types";
/** EU-funded share of all TED calls per quarter, with measured ramp/cliff effects (web/pipeline/export_money.py). */
export const REAL_EU_CYCLE = euCycleJson as unknown as EuCycleFile;
/** EU-funded vs other tenders: single-bid and failure rates (web/pipeline/export_money.py). */
export const REAL_EU_PROFILE = euProfileJson as unknown as EuProfileFile;
