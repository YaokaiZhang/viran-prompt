/** Real data from web/pipeline/build.py. The backtest itself lives in ../backtest.json. */
import alertsJson from "./alerts.json";
import casesJson from "./cases.json";
import buyersJson from "./buyers.json";
import cliffJson from "./cliff.json";
import metaJson from "./meta.json";
import type { AlertsFile, BuyersFile, CasesFile, CliffFile, MetaFile } from "./types";

export * from "./types";

export const REAL_ALERTS = alertsJson as unknown as AlertsFile;
export const REAL_CASES = casesJson as unknown as CasesFile;
export const REAL_BUYERS = buyersJson as unknown as BuyersFile;
export const REAL_CLIFF = cliffJson as unknown as CliffFile;
export const REAL_META = metaJson as unknown as MetaFile;
