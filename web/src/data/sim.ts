/**
 * ALL simulated data for Drawdown, in one module. Nothing here is a real claim.
 * Real facts live in facts.ts. Live buyers are coded (no real place names).
 * City of Tallinn appears only as a historical case file built from the real EIB facts.
 *
 * Single source of truth: every alert's pot, lead time and deadline are read from that
 * buyer's ledger, so the bid book, the drawer and the ledger always agree.
 */
import { FACTS } from "./facts";
import { eur as eurS } from "@/lib/motion";

export const SIMULATED = true;

export type SignalKey = "CLIFF" | "LOANS" | "CAP" | "ELECTION" | "COPY";
export const SIGNALS: { key: SignalKey; label: string; name: string; tip: string }[] = [
  { key: "CLIFF", label: "EU deadline", name: "EU money deadline", tip: "EU recovery fund money must be paid out by 31 Dec 2026: late spenders rush to tender, then stop." },
  { key: "LOANS", label: "Bank loan", name: "Follow the loans", tip: "A signed European Investment Bank loan to a public buyer means tenders 6-24 months later." },
  { key: "CAP", label: "Spend limit", name: "Contract limit runs out", tip: "Every multi-year contract states a spending limit (EU court ruling, 2021). Once it is used up, the buyer must re-tender." },
  { key: "ELECTION", label: "New council", name: "Election clock", tip: "New councils (French elections, Mar 2026) buy in order: studies first, then their investment plan." },
  { key: "COPY", label: "Neighbours", name: "Buyers copy buyers", tip: "A neighbouring buyer bought this and it worked; peers follow within 6-18 months." },
];
export const SIGNAL_LABEL: Record<SignalKey, string> = Object.fromEntries(SIGNALS.map((s) => [s.key, s.label])) as Record<SignalKey, string>;
export const SIGNAL_TIP: Record<SignalKey, string> = Object.fromEntries(SIGNALS.map((s) => [s.key, s.tip])) as Record<SignalKey, string>;

/** One-line definitions for the in-product key and tooltips (plain words only). */
export const GLOSSARY: Record<string, string> = {
  "EXPECTED €": "The € you can expect to win: chance of tender × your win chance × contract value × your margin − cost of bidding.",
  "EXPECTED LOSS": "Bidding here costs more than you can expect to win: the money behind the tender is gone.",
  CHANCE: "Chance the tender is published in the predicted window.",
  "WIN CHANCE": "Your chance of winning it, from your past win rate in this category.",
  "PUBLISHED IN": "Months until the tender is expected to be published.",
  "WHY NOW": "The money fact that triggered the alert.",
  "SPEND RATE": "How fast the fund is being spent, per month.",
  "EU RECOVERY FUND": "The EU's post-COVID recovery money (RRF). Every euro must be paid out by 31 Dec 2026.",
  "EIB LOAN": "A loan from the European Investment Bank, the EU's bank. It publishes public projects before it lends.",
  "SPEND LIMIT": "Since an EU court ruling (C-23/20, 2021), every multi-year contract must state a maximum spend.",
  "BUYER CODES": "Simulated buyers are coded: country, region letter, number (e.g. FR-N-0412).",
};
const MON_LONG = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
/** "MAY 2028": always a 4-digit year, so a month never reads like a day. */
export const monthYear = (mm: number, y: number) => `${MON_LONG[mm]} ${y}`;

/** Simulated "now" for every timeline: the month the app is looked at. */
export const NOW = { year: 2026, month: 10 }; // 0-based month: Nov 2026
const MON = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
export function monthLabel(offset: number, withYear = false) {
  const m = NOW.month + Math.round(offset);
  const y = NOW.year + Math.floor(m / 12);
  const mm = ((m % 12) + 12) % 12;
  return withYear ? `${MON[mm]} ${y}` : MON[mm];
}

/* deterministic PRNG so server and client agree */
function rng(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}
function hashStr(str: string) { let h = 2166136261; for (const c of str) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return Math.abs(h) || 1; }

/* ---------------- Ledger types ---------------- */
export type PotType = "EIB LOAN" | "EU RRF" | "FRAMEWORK CAP" | "OWN BUDGET" | "INVESTMENT PLAN";
/** What each fund type is called on screen. */
export const POT_LABEL: Record<PotType, string> = { "EIB LOAN": "EU bank loan", "EU RRF": "EU recovery fund", "FRAMEWORK CAP": "Contract limit", "OWN BUDGET": "Own budget", "INVESTMENT PLAN": "Investment plan" };
export type Prediction = { month: number; p: number; title: string; value: number; signal: SignalKey };
export type Pot = {
  id: string;
  lane: string;
  type: PotType;
  name: string;
  original: number;
  balance: number;
  /** Spend deadline label, or null when the pot has none (a loan). */
  deadline: string | null;
  deadlineAt: number | null; // months from now; hard stop
  burn: number; // per month
  capUsed?: number;
  predicted: Prediction[];
};
export type Ledger = { slug: string; buyer: string; code: string; pots: Pot[] };
export type PotState = "healthy" | "drawing" | "empty";
export function potState(p: Pot): PotState {
  if (p.balance / p.original < 0.05 || (p.deadlineAt !== null && p.deadlineAt <= 0) || p.capUsed === 100) return "empty";
  if (p.predicted.some((x) => x.month <= 6)) return "drawing";
  return "healthy";
}
const RRF_DEADLINE = FACTS.rrf.paymentsDue.toUpperCase();

/* ---------------- Bid book rows ---------------- */
// [buyer, slug, country, category, signals, lead, pT, pWin, value, margin, bidCost, wildcard?]
type Row = [string, string, string, string, SignalKey[], number, number, number, number, number, number, string?];
const ROWS: Row[] = [
  ["Municipality FR-N-0412", "fr-n-0412", "FR", "IT advisory services", ["ELECTION"], 4, 0.71, 0.42, 4_800_000, 0.16, 9_000],
  ["Region ES-R-0217", "es-r-0217", "ES", "Cleaning services", ["CAP"], 3, 0.58, 0.38, 6_400_000, 0.12, 7_000],
  ["Utility LV-R-0233", "lv-r-0233", "LV", "Road resurfacing", ["LOANS"], 7, 0.64, 0.3, 9_500_000, 0.11, 22_000],
  ["Province IT-P-1180", "it-p-1180", "IT", "School furniture", ["CLIFF"], 1, 0.82, 0.33, 3_100_000, 0.17, 6_000],
  ["Town FR-S-0778", "fr-s-0778", "FR", "Urban planning studies", ["ELECTION", "COPY"], 5, 0.69, 0.4, 2_600_000, 0.22, 5_000, "HIRING A PM"],
  ["Utility PL-G-0904", "pl-g-0904", "PL", "Water network works", ["LOANS"], 11, 0.55, 0.27, 12_000_000, 0.09, 30_000],
  ["Council NL-W-0310", "nl-w-0310", "NL", "Smart lighting", ["COPY"], 9, 0.49, 0.36, 3_900_000, 0.18, 8_000],
  ["Agency BE-C-0127", "be-c-0127", "BE", "Software licences", ["CAP"], 2, 0.61, 0.44, 2_200_000, 0.2, 4_000],
  ["District DE-K-0533", "de-k-0533", "DE", "Facility management", ["CAP"], 6, 0.42, 0.35, 5_600_000, 0.1, 9_000],
  ["Municipality FR-E-0251", "fr-e-0251", "FR", "Energy audits", ["ELECTION"], 3, 0.66, 0.41, 1_400_000, 0.24, 3_000],
  ["Region HR-Z-0088", "hr-z-0088", "HR", "Health centre fit-out", ["CLIFF"], 1, 0.78, 0.29, 4_200_000, 0.12, 8_000],
  ["Town SE-V-0614", "se-v-0614", "SE", "School transport", ["COPY"], 13, 0.45, 0.34, 2_900_000, 0.13, 6_000],
  ["Port authority LT-K-0042", "lt-k-0042", "LT", "Quay works", ["LOANS"], 15, 0.51, 0.22, 14_000_000, 0.08, 35_000],
  ["Hospital group AT-W-0390", "at-w-0390", "AT", "Medical IT", ["CAP"], 4, 0.57, 0.31, 3_300_000, 0.15, 7_000],
  ["Municipality FR-O-0933", "fr-o-0933", "FR", "Sports hall works", ["ELECTION"], 14, 0.52, 0.28, 3_800_000, 0.11, 9_000],
  ["Region RO-C-0175", "ro-c-0175", "RO", "Digital public services", ["CLIFF"], 2, 0.74, 0.26, 3_600_000, 0.14, 8_000],
  ["Council IE-D-0221", "ie-d-0221", "IE", "Cycle lanes", ["COPY"], 10, 0.47, 0.3, 2_400_000, 0.16, 5_000],
  ["University CZ-B-0067", "cz-b-0067", "CZ", "Lab equipment", ["LOANS"], 8, 0.53, 0.37, 2_800_000, 0.14, 6_000],
  ["Town FI-T-0402", "fi-t-0402", "FI", "Library furniture", ["COPY"], 12, 0.44, 0.39, 900_000, 0.21, 2_500],
  ["Agency SK-B-0150", "sk-b-0150", "SK", "Cleaning services", ["CAP"], 5, 0.5, 0.42, 1_300_000, 0.12, 3_000],
  ["Municipality FR-L-0516", "fr-l-0516", "FR", "Waste collection", ["ELECTION"], 18, 0.38, 0.25, 6_200_000, 0.08, 12_000],
  ["Region GR-A-0034", "gr-a-0034", "GR", "Flood defence works", ["LOANS"], 20, 0.41, 0.2, 11_000_000, 0.07, 28_000],
  ["City DK-A-0109", "dk-a-0109", "DK", "Street furniture", ["COPY"], 16, 0.4, 0.33, 1_200_000, 0.18, 3_000],
];

export type Stop = { id: string; buyer: string; slug: string; country: string; category: string; signals: SignalKey[]; reason: string; emptyAt: number; ev: number };
export const STOPS: Stop[] = [
  { id: "s01", buyer: "Agency PT-L-0091", slug: "pt-l-0091", country: "PT", category: "Civil works", signals: ["CLIFF"], reason: "EU money all spent", emptyAt: 1, ev: -14_000 },
  { id: "s02", buyer: "Region ES-M-0302", slug: "es-m-0302", country: "ES", category: "Digital schools", signals: ["CLIFF"], reason: "EU money all spent", emptyAt: 1, ev: -11_000 },
  { id: "s03", buyer: "Agency BE-L-0305", slug: "be-l-0305", country: "BE", category: "Printing services", signals: ["CAP"], reason: "Spend limit 100% used", emptyAt: 0, ev: -6_000 },
  { id: "s04", buyer: "Province IT-P-0716", slug: "it-p-0716", country: "IT", category: "Rail station works", signals: ["CLIFF"], reason: "EU money all spent", emptyAt: 1, ev: -22_000 },
  { id: "s05", buyer: "Utility DE-H-0281", slug: "de-h-0281", country: "DE", category: "Metering", signals: ["LOANS"], reason: "Loan fully spent", emptyAt: 0, ev: -9_000 },
  { id: "s06", buyer: "Town FR-N-0099", slug: "fr-n-0099", country: "FR", category: "Event services", signals: ["ELECTION"], reason: "Budget frozen", emptyAt: 0, ev: -4_000 },
].sort((a, b) => a.ev - b.ev) as Stop[];


/* ---------------- Ledgers (hand-made + generated) ---------------- */
const HAND: Ledger[] = [
  {
    slug: "fr-n-0412",
    buyer: "Municipality FR-N-0412",
    code: "FR · MUNICIPALITY",
    pots: [
      {
        id: "plan", lane: "PLAN", type: "INVESTMENT PLAN", name: "Multi-year investment plan", original: 24_000_000, balance: 21_600_000,
        deadline: "2026-2032", deadlineAt: null, burn: 600_000,
        predicted: [
          { month: 4, p: 0.71, title: "IT advisory services", value: 4_800_000, signal: "ELECTION" },
          { month: 10, p: 0.48, title: "School renovation", value: 7_500_000, signal: "ELECTION" },
        ],
      },
      {
        id: "rrf", lane: "EU", type: "EU RRF", name: "EU recovery money", original: 6_000_000, balance: 0,
        deadline: RRF_DEADLINE, deadlineAt: 1, burn: 0, predicted: [],
      },
      {
        id: "own", lane: "OWN", type: "OWN BUDGET", name: "Operating budget", original: 9_000_000, balance: 6_300_000,
        deadline: "31 DEC 2027", deadlineAt: 13, burn: 480_000,
        predicted: [{ month: 8, p: 0.37, title: "Event services", value: 300_000, signal: "COPY" }],
      },
    ],
  },
  {
    slug: "pt-l-0091",
    buyer: "Agency PT-L-0091",
    code: "PT · AGENCY",
    pots: [
      { id: "rrf", lane: "EU", type: "EU RRF", name: "EU recovery money", original: 52_000_000, balance: 0, deadline: RRF_DEADLINE, deadlineAt: 1, burn: 0, predicted: [] },
      { id: "cap", lane: "CAP", type: "FRAMEWORK CAP", name: "Civil works contract", original: 18_000_000, balance: 0, deadline: "ENDS " + monthLabel(9, true), deadlineAt: 0, burn: 0, capUsed: 100, predicted: [] },
      {
        id: "own", lane: "OWN", type: "OWN BUDGET", name: "Capital budget 2027", original: 4_000_000, balance: 4_000_000, deadline: "31 DEC 2027", deadlineAt: 13, burn: 300_000,
        predicted: [{ month: 9, p: 0.29, title: "Maintenance works", value: 600_000, signal: "COPY" }],
      },
    ],
  },
];

const TYPE_OF: Record<SignalKey, PotType> = { LOANS: "EIB LOAN", CLIFF: "EU RRF", CAP: "FRAMEWORK CAP", ELECTION: "INVESTMENT PLAN", COPY: "OWN BUDGET" };
const LANE_OF: Record<PotType, string> = { "EIB LOAN": "LOAN", "EU RRF": "EU", "FRAMEWORK CAP": "LIMIT", "OWN BUDGET": "OWN", "INVESTMENT PLAN": "PLAN" };
const NAME_OF: Record<PotType, string> = { "EIB LOAN": "EU bank loan", "EU RRF": "EU recovery money", "FRAMEWORK CAP": "Multi-year contract", "OWN BUDGET": "Own budget", "INVESTMENT PLAN": "Investment plan" };

function generate(slug: string): Ledger | null {
  const rows = ROWS.filter((r) => r[1] === slug);
  const stops = STOPS.filter((s) => s.slug === slug);
  if (!rows.length && !stops.length) return null;
  const r = rng(hashStr(slug));
  const pots: Pot[] = [];
  rows.forEach(([, , , category, signals, lead, pT, , value], i) => {
    const type = TYPE_OF[signals[0]];
    const original = Math.max(value * 1.6, Math.round(4 + r() * 20) * 1_000_000);
    const share = type === "EU RRF" ? 0.12 + r() * 0.1 : type === "FRAMEWORK CAP" ? 0.06 + r() * 0.2 : 0.3 + r() * 0.5;
    const balance = Math.round((original * share) / 10_000) * 10_000;
    const capUsed = type === "FRAMEWORK CAP" ? Math.round((1 - balance / original) * 100) : undefined;
    // a cap is spent out exactly when the re-tender is due; other pots outlast the predicted draw
    const burn = type === "EU RRF" ? balance : type === "FRAMEWORK CAP" ? Math.round(balance / Math.max(1, lead) / 10_000) * 10_000 : Math.round(balance / (lead + 8 + r() * 10) / 10_000) * 10_000;
    pots.push({
      id: `p${i}`, lane: LANE_OF[type], type, name: NAME_OF[type], original, balance,
      deadline: type === "EU RRF" ? RRF_DEADLINE : type === "EIB LOAN" ? null : type === "FRAMEWORK CAP" ? "ENDS " + monthLabel(lead + 7, true) : monthLabel(lead + 9, true),
      deadlineAt: type === "EU RRF" ? 1 : null,
      burn, capUsed,
      predicted: [{ month: lead, p: pT, title: category, value, signal: signals[0] }],
    });
  });
  stops.forEach((s, i) => {
    const type = TYPE_OF[s.signals[0]];
    const original = Math.round(3 + r() * 30) * 1_000_000;
    pots.push({
      id: `s${i}`, lane: LANE_OF[type], type, name: s.category + " budget", original, balance: 0,
      deadline: type === "EU RRF" ? RRF_DEADLINE : null, deadlineAt: Math.max(0, s.emptyAt),
      burn: 0, capUsed: type === "FRAMEWORK CAP" ? 100 : undefined, predicted: [],
    });
  });
  if (pots.length < 2) {
    const o = Math.round(2 + r() * 8) * 1_000_000;
    pots.push({
      id: "own", lane: "OWN", type: "OWN BUDGET", name: "Capital budget 2027", original: o, balance: o, deadline: "31 DEC 2027", deadlineAt: 13,
      burn: Math.round(o * 0.05), predicted: [{ month: 15, p: 0.31, title: "Maintenance services", value: Math.round(o * 0.1), signal: "COPY" }],
    });
  }
  const src = rows[0] ?? null;
  const st = stops[0] ?? null;
  return { slug, buyer: src ? src[0] : st!.buyer, code: `${src ? src[2] : st!.country} · ${(src ? src[0] : st!.buyer).split(" ").slice(0, -1).join(" ").toUpperCase()}`, pots };
}

const LEDGER_CACHE = new Map<string, Ledger | null>();
export function getLedger(slug: string): Ledger | null {
  if (!LEDGER_CACHE.has(slug)) LEDGER_CACHE.set(slug, HAND.find((l) => l.slug === slug) ?? generate(slug));
  return LEDGER_CACHE.get(slug)!;
}

/* ---------------- Alerts, derived from the ledgers ---------------- */
export type Alert = {
  id: string; buyer: string; slug: string; country: string; category: string; signals: SignalKey[];
  lead: number; pTender: number; pWin: number; value: number; margin: number; bidCost: number; ev: number;
  pot: { id: string; name: string; type: PotType; remaining: number; spentPct: number; deadline: string | null; state: PotState; balance: number; original: number; burn: number };
  why: string;
  trigger: string;
  actions: string[];
  wildcard?: string;
};
const ACTIONS: Record<SignalKey, string[]> = {
  ELECTION: ["Meet the buyer's adviser", "Prepare references", "Watch for prior notice"],
  LOANS: ["Read the bank's project sheet", "Map the works packages", "Line up a local partner"],
  CAP: ["Track the contract's spend monthly", "Prepare a re-tender offer", "Answer the market consultation"],
  CLIFF: ["Pre-qualify this month", "Bid before 31 Dec", "Plan for the drop after"],
  COPY: ["Study the first buyer's spec", "Ask them for a reference", "Pitch the neighbours"],
};
function why(sig: SignalKey, pot: Pot, category: string, lead: number) {
  switch (sig) {
    case "LOANS": return `European Investment Bank loan: ${eurS(pot.balance)} of ${eurS(pot.original)} still to spend, at ${eurS(pot.burn)} a month; ${category.toLowerCase()} not yet tendered.`;
    case "CLIFF": return `${eurS(pot.balance)} of EU recovery money left, and it must be paid out by 31 Dec 2026.`;
    case "CAP": return `The current contract's spending limit is ${pot.capUsed}% used, at ${eurS(pot.burn)} a month: used up in ~${lead} months, long before its end date.`;
    case "ELECTION": return `New council since March 2026; advisory work comes first in its plan.`;
    case "COPY": return `A neighbouring buyer bought ${category.toLowerCase()} and it worked; peers follow within 6-18 months.`;
  }
}
/** Short "why now" for the bid book row. */
function trigger(sig: SignalKey, pot: Pot) {
  switch (sig) {
    case "LOANS": return `Loan: ${eurS(pot.balance)} left`;
    case "CLIFF": return `EU money: ${eurS(pot.balance)} left`;
    case "CAP": return `Limit ${pot.capUsed}% used`;
    case "ELECTION": return "Elected Mar 2026";
    case "COPY": return "Neighbour bought it";
  }
}

export const ALERTS: Alert[] = ROWS.map(([buyer, slug, country, category, signals, , pT, pWin, value, margin, bidCost, wildcard], i) => {
  const l = getLedger(slug)!;
  const pot = l.pots.find((p) => p.predicted.some((x) => x.title === category))!;
  const pred = pot.predicted.find((x) => x.title === category)!;
  const ev = Math.round(pT * pWin * value * margin - bidCost);
  const remaining = pot.balance / pot.original;
  return {
    id: `a${String(i + 1).padStart(2, "0")}`,
    buyer, slug, country, category, signals, lead: pred.month, pTender: pred.p, pWin, value, margin, bidCost, ev, wildcard,
    pot: { id: pot.id, name: pot.name, type: pot.type, remaining, spentPct: Math.round((1 - remaining) * 100), deadline: pot.deadline, state: potState(pot), balance: pot.balance, original: pot.original, burn: pot.burn },
    why: why(signals[0], pot, category, pred.month),
    trigger: trigger(signals[0], pot),
    actions: ACTIONS[signals[0]],
  };
});

export const LEDGER_SLUGS = Array.from(new Set(["fr-n-0412", "pt-l-0091", ...ALERTS.map((a) => a.slug), ...STOPS.map((s) => s.slug)]));

/* ---------------- Tallinn: historical case file (real facts, no live prediction) ---------------- */
export const TALLINN_CASE = {
  slug: "tallinn",
  buyer: FACTS.eib.promoter,
  project: FACTS.eib.project,
  name: FACTS.eib.name,
  amountLabel: FACTS.eib.amountLabel,
  signed: FACTS.eib.signed,
  /** 6-24 months after signature: the window the loans signal would have predicted. */
  window: { from: "Jun 2022", to: "Dec 2023", fromMonth: 6, toMonth: 24 },
  sourceUrl: `https://www.eib.org/en/projects/all/${FACTS.eib.project}`,
};

/* ---------------- Cliff ---------------- */
export const CLIFF_MONTHS = ["DEC", "JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC", "JAN", "FEB", "MAR"];
export const CLIFF_AUG = 8;
export const CLIFF_DEC = 12;
export const CLIFF_JUN = 6;
export const CLIFF_LAST_DATA = 11;
export const CLIFF_AGG = [0.42, 0.45, 0.5, 0.55, 0.6, 0.66, 0.74, 0.86, 1, 0.9, 0.86, 0.82, 0.78, 0.09, 0.07, 0.08];

export type CountryStatus = "FAR BEHIND" | "BEHIND" | "ON TRACK" | "AHEAD";
export type Country = { code: string; status: CountryStatus; behindPct: number; series: number[] };
/**
 * 27 anonymous EU member states (RRF covers EU members only), simulated with distinct profiles:
 * far behind (late spike, hard cliff), behind (surge then cliff), on track (gentle hump, soft landing),
 * ahead (spent early, flat). Codes are assigned by "most behind".
 */
const PROFILE: CountryStatus[] = ["FAR BEHIND", "BEHIND", "ON TRACK", "AHEAD", "BEHIND", "ON TRACK", "FAR BEHIND", "ON TRACK", "AHEAD", "BEHIND", "ON TRACK", "BEHIND", "AHEAD", "ON TRACK", "FAR BEHIND", "BEHIND", "ON TRACK", "AHEAD", "BEHIND", "ON TRACK", "ON TRACK", "BEHIND", "AHEAD", "ON TRACK", "BEHIND", "ON TRACK", "AHEAD"];
export const COUNTRIES: Country[] = (() => {
  const raw = PROFILE.map((status, n) => {
    const r = rng(9001 + n * 131);
    const base = 0.3 + r() * 0.14;
    const peakAt = status === "FAR BEHIND" ? 10 + Math.floor(r() * 2) : status === "BEHIND" ? 7 + Math.floor(r() * 3) : status === "ON TRACK" ? 4 + Math.floor(r() * 4) : 1 + Math.floor(r() * 3);
    const peak = status === "FAR BEHIND" ? 2.3 + r() * 0.5 : status === "BEHIND" ? 1.6 + r() * 0.4 : status === "ON TRACK" ? 1.12 + r() * 0.2 : 1.05 + r() * 0.15;
    const after = status === "FAR BEHIND" ? 0.04 + r() * 0.04 : status === "BEHIND" ? 0.12 + r() * 0.1 : status === "ON TRACK" ? 0.45 + r() * 0.2 : 0.7 + r() * 0.15;
    const width = status === "FAR BEHIND" ? 2.2 : status === "BEHIND" ? 3.5 + r() * 1.5 : 5 + r() * 3;
    const series = CLIFF_MONTHS.map((_, i) => {
      const nz = (r() - 0.5) * 0.07;
      if (i <= CLIFF_DEC) {
        const bump = Math.exp(-(((i - peakAt) / width) ** 2));
        const pre = status === "AHEAD" ? base * (1 - i * 0.025) : base;
        return Math.max(0.04, pre + base * (peak - 1) * bump + nz);
      }
      return Math.max(0.02, base * after + nz * 0.3);
    });
    const behindPct = Math.round(status === "FAR BEHIND" ? 55 + r() * 20 : status === "BEHIND" ? 28 + r() * 20 : status === "ON TRACK" ? 6 + r() * 14 : r() * 4);
    return { status, behindPct, series };
  });
  // codes follow no ranking (so the grid reads as a comparison, not a sorted list)
  return raw.map((c, i) => ({ ...c, code: `EU-${String(i + 1).padStart(2, "0")}` }));
})();
export const CLIFF_STOPS: Stop[] = STOPS.filter((s) => s.signals.includes("CLIFF"));

/* ---------------- Story-only visuals ---------------- */
/** Bid book chapter rows: buyer code, signal, EV (K€). Two negatives drop below "don't bid". */
const codeOf = (buyer: string) => buyer.split(" ").pop()!;
function bookRow(code: string) {
  const a = ALERTS.find((x) => codeOf(x.buyer) === code);
  if (a) return { code, signal: a.signals[0], ev: Math.round(a.ev / 1000), category: a.category, wildcard: a.wildcard };
  const s = STOPS.find((x) => codeOf(x.buyer) === code)!;
  return { code, signal: s.signals[0], ev: Math.round(s.ev / 1000), category: s.category };
}
/** Same EVs as the app's bid book (derived from ALERTS / STOPS), shown in the order the chapter shuffles. */
export const BOOK_ROWS: { code: string; signal: SignalKey; ev: number; category: string; wildcard?: string }[] =
  ["FR-N-0412", "PT-L-0091", "LV-R-0233", "ES-R-0217", "IT-P-0716", "NL-W-0310", "IT-P-1180"].map(bookRow);
export const BOOK_SHUFFLE = [1, 5, 2, 4, 0, 6, 3];

/** Town graph, precomputed (jittered hex lattice; BFS distance from the central origin, -1 = beyond reach). */
export const CASCADE: { pts: [number, number][]; edges: [number, number][]; origin: number; dist: number[]; parent: number[] } = {"pts":[[97,99],[201,84],[308,91],[394,96],[501,91],[595,93],[694,84],[153,183],[257,168],[353,177],[455,185],[530,178],[647,182],[736,180],[121,275],[203,262],[311,262],[389,262],[492,261],[601,267],[692,274],[145,349],[254,354],[346,347],[455,344],[537,351],[640,363],[732,347],[108,437],[202,440],[298,443],[401,436],[505,441],[599,445],[689,442],[156,534],[263,528],[353,525],[446,527],[536,528],[644,538],[722,537]],"edges":[[0,7],[1,2],[1,8],[2,3],[2,8],[2,9],[3,4],[3,9],[3,10],[4,5],[4,10],[4,11],[5,6],[5,11],[5,12],[6,12],[7,8],[8,9],[8,15],[8,16],[9,10],[9,16],[9,17],[10,11],[10,17],[10,18],[11,12],[11,19],[12,19],[12,20],[13,20],[14,21],[15,16],[15,21],[15,22],[16,17],[16,22],[16,23],[17,18],[17,23],[18,19],[18,24],[18,25],[19,20],[20,26],[20,27],[21,22],[21,28],[22,23],[22,29],[22,30],[23,24],[23,30],[23,31],[24,25],[24,31],[24,32],[25,26],[25,32],[25,33],[26,27],[26,33],[26,34],[27,34],[28,29],[28,35],[29,30],[29,35],[29,36],[30,31],[30,36],[30,37],[31,32],[31,37],[31,38],[32,33],[32,38],[32,39],[33,34],[33,39],[33,40],[34,40],[34,41],[35,36],[36,37],[37,38],[38,39],[39,40],[40,41]],"origin":17,"dist":[-1,3,2,2,2,3,-1,3,2,1,1,2,3,-1,-1,2,1,0,1,2,3,3,2,1,2,2,3,-1,-1,3,2,2,3,3,-1,-1,3,3,3,-1,-1,-1],"parent":[7,2,9,9,10,4,5,8,9,17,17,10,11,20,21,16,17,-1,17,18,19,15,16,17,18,18,25,20,21,22,23,23,24,25,26,29,30,30,31,32,33,34]};
