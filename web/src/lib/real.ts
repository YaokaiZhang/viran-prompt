/**
 * Helpers for the REAL data (src/data/real): labels, dates, money, and the expected-€ model.
 * Every assumption of the expected-€ model lives in ASSUMPTIONS, in plain words, and is shown in the drawer.
 */
import { REAL_ALERTS, REAL_META, type Alert, type RuleKey, type Tier } from "@/data/real";
import { eur } from "@/lib/motion";
import horizonJson from "@/data/horizon.json";

/* ---------------- rules ---------------- */
export const RULE_SHORT: Record<RuleKey, string> = {
  PIN: "Planned",
  RELAUNCH: "Relaunch",
  EXPIRY: "Expiring",
  CADENCE: "Regular",
  NEIGHBOUR: "Neighbours",
};
export const RULE_TIP: Record<RuleKey, string> = {
  PIN: "The buyer announced a planned purchase and has not tendered it yet.",
  RELAUNCH: "The buyer cancelled a tender and has not relaunched it yet.",
  EXPIRY: "A current contract runs out soon; buyers re-tender before the end.",
  CADENCE: "The buyer tenders this category on a regular rhythm; the next one is due.",
  NEIGHBOUR: "A nearby buyer bought this for the first time. Switched off: it did worse than the simple guess.",
};
export const RULE_NAME = Object.fromEntries(REAL_META.rules.map((r) => [r.key, r.name])) as Record<RuleKey, string>;
export const ACTIVE_RULES = REAL_META.rules.filter((r) => r.on).map((r) => r.key);

/* ---------------- places ---------------- */
const COUNTRY: Record<string, string> = {
  AT: "Austria", BG: "Bulgaria", CZ: "Czechia", DE: "Germany", DK: "Denmark", EE: "Estonia", EL: "Greece", ES: "Spain",
  FI: "Finland", FR: "France", HU: "Hungary", IE: "Ireland", INTL: "EU institution", IS: "Iceland", IT: "Italy",
  LT: "Lithuania", LU: "Luxembourg", LV: "Latvia", NL: "Netherlands", NO: "Norway", PL: "Poland", PT: "Portugal",
  RO: "Romania", SE: "Sweden", SI: "Slovenia", SK: "Slovakia", HR: "Croatia", BE: "Belgium", CY: "Cyprus", MT: "Malta",
};
export const countryName = (c: string) => COUNTRY[c] ?? c;

/* ---------------- dates ---------------- */
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** The month the data ends in (data published up to 26 Nov 2026). */
export const NOW_MONTH = "2026-11";
export const monthIndex = (ym: string) => { const [y, m] = ym.split("-").map(Number); return y * 12 + (m - 1); };
export const monthsBetween = (a: string, b: string) => monthIndex(b.slice(0, 7)) - monthIndex(a.slice(0, 7));
/** "2027-05" -> "May 2027" */
export const fmtMonth = (ym: string) => { const [y, m] = ym.split("-").map(Number); return `${MON[m - 1]} ${y}`; };
/** "2026-06-08" -> "8 Jun 2026" */
export const fmtDate = (d: string) => { const [y, m, dd] = d.split("-").map(Number); return `${dd} ${MON[m - 1]} ${y}`; };
/** "Dec 2026 – May 2027", or "Mar – Jul 2027" within one year. */
export function fmtWindow(w: { from: string; to: string }) {
  if (w.from === w.to) return fmtMonth(w.from);
  return w.from.slice(0, 4) === w.to.slice(0, 4) ? `${MON[Number(w.from.slice(5)) - 1]} – ${fmtMonth(w.to)}` : `${fmtMonth(w.from)} – ${fmtMonth(w.to)}`;
}
/** Compact, for table cells: "DEC 26–MAY 27". */
export function fmtWindowShort(w: { from: string; to: string }) {
  const s = (ym: string) => `${MON[Number(ym.slice(5)) - 1].toUpperCase()} ${ym.slice(2, 4)}`;
  return w.from === w.to ? s(w.from) : `${s(w.from)}–${s(w.to)}`;
}
export const windowMonths = (w: { from: string; to: string }) => monthsBetween(w.from, w.to) + 1;

/* ---------------- model tiers ---------------- */
export const TIER_LABEL: Record<Tier, string> = { likely: "Likely", watch: "Possible" };
export const TIER_TIP: Record<Tier, string> = {
  likely: "Chance of 50% or more in the peak month. In the walk-forward test about two in three such flags came true.",
  watch: "Chance of 20–50% in the peak month. Possible: fewer of these come true.",
};
/** Months of p_month in order, as [ym, p]. */
export const monthChances = (a: Alert): [string, number][] => Object.entries(a.p_month ?? {}).sort(([x], [y]) => x.localeCompare(y));

/* ---------------- money ---------------- */
/**
 * Rough rates (units per €1), only to rank alerts in one currency. Not live rates.
 */
export const FX_PER_EUR: Record<string, number> = {
  EUR: 1, NOK: 11.7, SEK: 11.2, DKK: 7.46, ISK: 150, PLN: 4.3, CZK: 25, HUF: 400, RON: 5, BGN: 1.96, USD: 1.08, GBP: 0.85, CHF: 0.94,
};
export const toEur = (v: number | null, cur: string | null) => (v === null || !cur || !FX_PER_EUR[cur] ? null : v / FX_PER_EUR[cur]);
/** Value as published: "€2.4M" or "NOK 24M". */
export function fmtMoney(v: number | null, cur: string | null) {
  if (v === null) return "—";
  const s = v >= 1e9 ? `${(v / 1e9).toFixed(v >= 1e10 ? 0 : 1)}B` : eur(v).replace("€", "");
  return !cur || cur === "EUR" ? `€${s}` : `${cur} ${s}`;
}

/* ---------------- expected € ---------------- */
const KNOWN_BIDS = REAL_ALERTS.alerts.map((a) => a.last_award_bids).filter((b): b is number => b !== null).sort((a, b) => a - b);
/** Typical number of bids where the buyer published one (median over the alerts). */
export const TYPICAL_BIDS = KNOWN_BIDS.length ? KNOWN_BIDS[Math.floor((KNOWN_BIDS.length - 1) / 2)] : 2;
export const MARGIN = 0.1;
export const BID_COST = 10_000;
export const VALUE_CAP = 50_000_000;

/** The whole model in plain words. Shown once, in the drawer. */
export const ASSUMPTIONS: string[] = [
  "Chance in window: the model's chance of at least one call in the 3-month window, measured on past months (not a product of monthly chances).",
  `Win chance: you are one more bidder with even odds, so 1 ÷ (last award's bids + 1). Bids not published: we use ${TYPICAL_BIDS}, the typical count.`,
  `Value: the last value the buyer published for this kind of purchase, counted up to ${eur(VALUE_CAP, 0)}. Bigger figures are usually multi-year ceilings.`,
  "Other currencies: converted at rough rates, only to rank.",
  `Your margin: ${Math.round(MARGIN * 100)}%. Cost of one bid: ${eur(BID_COST)}. Both assumed; yours may differ.`,
];

export type Scored = Alert & {
  months: number;
  pWindow: number;
  pWin: number;
  bidsUsed: number;
  bidsKnown: boolean;
  valueEur: number | null;
  valueUsed: number | null;
  capped: boolean;
  converted: boolean;
  ev: number | null;
  lead: number; // months from now to the start of the window
};

export function score(a: Alert): Scored {
  const months = windowMonths(a.window);
  const pWindow = a.p_window_3m ?? 1 - (1 - a.probability) ** months;
  const bidsKnown = a.last_award_bids !== null;
  const bidsUsed = a.last_award_bids ?? TYPICAL_BIDS;
  const pWin = 1 / (bidsUsed + 1);
  const valueEur = toEur(a.value, a.currency);
  const valueUsed = valueEur === null ? null : Math.min(valueEur, VALUE_CAP);
  const ev = valueUsed === null ? null : Math.round(pWindow * pWin * valueUsed * MARGIN - BID_COST);
  return {
    ...a, months, pWindow, pWin, bidsUsed, bidsKnown, valueEur, valueUsed,
    capped: valueEur !== null && valueEur > VALUE_CAP,
    converted: !!a.currency && a.currency !== "EUR",
    ev,
    lead: Math.max(0, monthsBetween(NOW_MONTH, a.window.from)),
  };
}

export const SCORED: Scored[] = REAL_ALERTS.alerts.map(score);
export const STOPS = REAL_ALERTS.stops;

/** A notice ref like "ted:FI:49229-2026" -> "TED 49229-2026"; long ids are left out: "Hilma". */
const SOURCE: Record<string, string> = {
  ted: "TED", hilma: "Hilma", doffin: "Doffin", boamp: "BOAMP", base_pt: "BASE", eu_ft: "EU Funding & Tenders", mercell: "Mercell",
  iub: "IUB", enarocanje: "e-JN", etenders_ie: "eTenders", tenderned: "TenderNed", nen: "NEN", bkms: "Vergabe", ekr: "EKR", uvo: "ÚVO",
  usp_at: "USP", eu_supply: "EU-Supply", epps_lt: "CVP IS", platformazakupowa: "Platforma Zakupowa", deutschebahn: "Deutsche Bahn",
  pvl: "PVL", ezamowienia: "e-Zamówienia", rhr: "Riigihanked", start_toscana: "START Toscana",
};
export function sourceName(ref: string) {
  const [src, , id] = ref.split(":");
  const name = SOURCE[src] ?? src.toUpperCase();
  return src === "ted" || src === "boamp" || src === "doffin" ? `${name} ${id}` : name;
}

/** A model reason in a few words, for a table cell: "587 calls in 2 yrs", "Contract ends Jun 2027". */
export function shortReason(text: string) {
  const rules: [RegExp, (m: RegExpMatchArray) => string][] = [
    [/^Published ([\d,]+) calls in this division in (\d+) years/, (m) => `${m[1]} calls in ${m[2]} yrs`],
    [/^Active buyer: ([\d,]+) calls across all divisions in the last 12 months/, (m) => `Active buyer · ${m[1]} calls/yr`],
    [/^Called in (\w+) in (.+)$/, (m) => `Calls every ${m[1]} · ${m[2].replace(/\d\d(\d\d)/g, "’$1").replace(" and", ",")}`],
    [/^Busy market: ([\d,]+) calls in .+ in (\w\w)\b/, (m) => `Busy market in ${m[2]}`],
    [/^A contract ends (\w+ \d{4})/, (m) => `Contract ends ${m[1]}`],
    [/^Planned-purchase notice of (\d+ \w+ \d{4})/, (m) => `Planned purchase · ${m[1]}`],
    [/^(\d+) planned-purchase notices/, (m) => `${m[1]} planned purchases`],
    [/^Cancelled a procedure on (\d+ \w+ \d{4})/, (m) => `Cancelled ${m[1]} · not relaunched`],
    [/^Usually every (\d+) days → due in (.+)$/, (m) => `Due ${m[2]} · every ${m[1]} d`],
  ];
  for (const [re, f] of rules) { const m = text.match(re); if (m) return f(m); }
  return text;
}

/** One chance format everywhere: ">99%" at the top (never "100%"), else a whole percent. */
export const fmtChance = (p: number) => (p >= 0.995 ? ">99%" : `${Math.round(p * 100)}%`);

/** A share as a plain "n in d" (smallest denominator up to 10 that is within 0.02, else the closest). */
export function inN(v: number) {
  let best = { n: 0, d: 1, e: Infinity };
  for (let d = 2; d <= 10; d++) {
    const n = Math.max(1, Math.round(v * d)), e = Math.abs(n / d - v);
    if (e <= 0.02 && best.e > 0.02) { best = { n, d, e }; break; }
    if (e < best.e) best = { n, d, e };
  }
  return `${best.n} in ${best.d}`;
}

/* ---------------- the 3-month backtest by how far ahead (horizon.json) ---------------- */
type TopK = Record<string, { right: number; caught: number }>;
type HRow = { p100: number; false_alarms_top100: number; ap: number; topk?: TopK; topk_exact_month?: TopK };
export type HorizonFile = { window_months: number; lookback_months: number; n_test_months: number; tests: string[]; leads: Record<string, { model: HRow; calls_12m: HRow }> };
export const HORIZON = horizonJson as unknown as HorizonFile;
/** Leads in months, ascending ("3", "6", "12", "18"). */
export const LEADS = Object.keys(HORIZON.leads).sort((a, b) => Number(a) - Number(b));
/** The furthest lead that has the list-size table. */
export const TUNE_LEAD = [...LEADS].reverse().find((l) => HORIZON.leads[l].model.topk) ?? LEADS[0];

/** Fewer false alarms or fewer misses, by list size (horizon.json topk at TUNE_LEAD): a short list vs a long one. */
export const TUNE: { want: string; take: number; right: number; times: number | null }[] = (() => {
  const tk = HORIZON.leads[TUNE_LEAD]?.model.topk;
  if (!tk) return [];
  const ks = Object.keys(tk).map(Number).sort((a, b) => a - b);
  const short = ks[0], long = ks.find((k) => k >= 2000) ?? ks[ks.length - 1];
  return [
    { want: "Want fewer false alarms?", take: short, right: Math.round(tk[short].right * 100), times: null },
    { want: "Want to miss less?", take: long, right: Math.round(tk[long].right * 100), times: Math.round(tk[long].caught / tk[short].caught) },
  ];
})();

/** Model inputs in plain words (keys from model.json features). */
export const FEATURE_PLAIN: Record<string, string> = {
  k_all: "How often the buyer bought this before",
  k12: "Tenders in this category in the last year",
  k24: "Tenders in this category in the last 2 years",
  b_k12: "How busy the buyer was in the last year",
  b_kall: "The buyer's all-time number of tenders",
  cd_k12: "How busy this market is in the country",
  recent: "How recently it last bought this",
  b_share: "How much of its buying is this category",
  pin_open: "A planned-purchase notice not yet followed by a tender",
  canc_open: "A cancelled tender not yet relaunched",
  pin_n12: "Planned-purchase notices in the last year",
  end_inwin: "A contract running out",
  cad_near: "Its usual buying rhythm points to now",
  lag12: "It bought in the same month last year",
  lag24: "It bought in the same month 2 years ago",
  lag36: "It bought in the same month 3 years ago",
  same_moy_rate: "It usually buys in this month",
};

