/**
 * ALL simulated data for Drawdown, in one module. Nothing here is a real claim.
 * Real facts live in facts.ts. Simulated buyers use codes, never real place names
 * (exception: City of Tallinn, whose EIB loan is a real fact; its other pots are simulated).
 */
import { FACTS } from "./facts";

export const SIMULATED = true;

export type SignalKey = "CLIFF" | "LOANS" | "CAP" | "ELECTION" | "COPY" | "BOOK";
export const SIGNALS: { key: SignalKey; label: string; name: string }[] = [
  { key: "CLIFF", label: "Cliff", name: "EU-money cliff" },
  { key: "LOANS", label: "Loans", name: "Follow the loans" },
  { key: "CAP", label: "Cap", name: "Contract cap runs out" },
  { key: "ELECTION", label: "Election", name: "Election clock" },
  { key: "COPY", label: "Copy", name: "Buyers copy buyers" },
  { key: "BOOK", label: "Book", name: "Your bid book history" },
];

/** Simulated "now" for every timeline: the month the app is looked at. */
export const NOW = { year: 2026, month: 10 }; // 0-based month: Nov 2026
const MON = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
export function monthLabel(offset: number, withYear = false) {
  const m = NOW.month + offset;
  const y = NOW.year + Math.floor(m / 12);
  const mm = ((m % 12) + 12) % 12;
  return withYear ? `${MON[mm]} ${String(y).slice(2)}` : MON[mm];
}

/* deterministic PRNG so server and client agree */
function rng(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}
function hashStr(str: string) { let h = 2166136261; for (const c of str) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return Math.abs(h) || 1; }

/* ---------------- Bid book ---------------- */
export type Alert = {
  id: string;
  buyer: string;
  slug: string;
  country: string;
  category: string;
  signals: SignalKey[];
  lead: number; // months until the tender is expected
  pTender: number;
  pWin: number;
  value: number;
  margin: number;
  bidCost: number;
  ev: number;
  pot: { name: string; spentPct: number; deadline: string; series: number[]; deadlineAt: number };
  actions: string[];
  wildcard?: string;
};
export type Stop = {
  id: string;
  buyer: string;
  slug: string;
  country: string;
  category: string;
  signals: SignalKey[];
  reason: string;
  emptyAt: number; // months from now until the pot is empty
  ev: number;
};

const ACTIONS: Record<SignalKey, string[]> = {
  ELECTION: ["Meet the buyer's adviser", "Prepare references", "Watch for prior notice"],
  LOANS: ["Read the loan's project sheet", "Map the works packages", "Line up a local partner"],
  CAP: ["Track cap usage monthly", "Prepare a re-tender offer", "Answer market consultation"],
  CLIFF: ["Pre-qualify this month", "Bid before 31 Dec", "Plan for the drop after"],
  COPY: ["Study the first buyer's spec", "Ask them for a reference", "Pitch the neighbours"],
  BOOK: ["Reuse last winning bid", "Check the incumbent", "Confirm bid cost cap"],
};

// [buyer, slug, country, category, signals, lead, pT, pWin, value, margin, bidCost, wildcard?]
type Row = [string, string, string, string, SignalKey[], number, number, number, number, number, number, string?];
const ROWS: Row[] = [
  ["Municipality FR-N-0412", "fr-n-0412", "FR", "IT advisory services", ["ELECTION"], 4, 0.71, 0.42, 4_800_000, 0.16, 9_000],
  ["City of Tallinn", "tallinn", "EE", "Road works", ["LOANS", "BOOK"], 7, 0.64, 0.3, 9_500_000, 0.11, 22_000],
  ["Region ES-R-0217", "es-r-0217", "ES", "Cleaning services", ["CAP"], 3, 0.58, 0.38, 6_400_000, 0.12, 7_000],
  ["Province IT-P-1180", "it-p-1180", "IT", "School furniture", ["CLIFF"], 1, 0.82, 0.33, 3_100_000, 0.17, 6_000],
  ["Town FR-S-0778", "fr-s-0778", "FR", "Urban planning studies", ["ELECTION", "COPY"], 5, 0.69, 0.4, 2_600_000, 0.22, 5_000, "HIRING A PM"],
  ["Utility PL-G-0904", "pl-g-0904", "PL", "Water network works", ["LOANS"], 11, 0.55, 0.27, 12_000_000, 0.09, 30_000],
  ["Council NL-W-0310", "nl-w-0310", "NL", "Smart lighting", ["COPY"], 9, 0.49, 0.36, 3_900_000, 0.18, 8_000],
  ["Agency BE-C-0127", "be-c-0127", "BE", "Software licences", ["CAP", "BOOK"], 2, 0.61, 0.44, 2_200_000, 0.2, 4_000],
  ["District DE-K-0533", "de-k-0533", "DE", "Facility management", ["CAP"], 6, 0.42, 0.35, 5_600_000, 0.1, 9_000],
  ["Municipality FR-E-0251", "fr-e-0251", "FR", "Energy audits", ["ELECTION"], 3, 0.66, 0.41, 1_400_000, 0.24, 3_000],
  ["Region HR-Z-0088", "hr-z-0088", "HR", "Health centre fit-out", ["CLIFF"], 1, 0.78, 0.29, 4_200_000, 0.12, 8_000],
  ["Town SE-V-0614", "se-v-0614", "SE", "School transport", ["COPY"], 13, 0.45, 0.34, 2_900_000, 0.13, 6_000],
  ["Port authority LT-K-0042", "lt-k-0042", "LT", "Quay works", ["LOANS"], 15, 0.51, 0.22, 14_000_000, 0.08, 35_000],
  ["Hospital group AT-W-0390", "at-w-0390", "AT", "Medical IT", ["CAP"], 4, 0.57, 0.31, 3_300_000, 0.15, 7_000],
  ["Municipality FR-O-0933", "fr-o-0933", "FR", "Sports hall works", ["ELECTION"], 14, 0.52, 0.28, 3_800_000, 0.11, 9_000],
  ["Region RO-C-0175", "ro-c-0175", "RO", "Digital public services", ["CLIFF", "BOOK"], 2, 0.74, 0.26, 3_600_000, 0.14, 8_000],
  ["Council IE-D-0221", "ie-d-0221", "IE", "Cycle lanes", ["COPY"], 10, 0.47, 0.3, 2_400_000, 0.16, 5_000],
  ["University CZ-B-0067", "cz-b-0067", "CZ", "Lab equipment", ["LOANS"], 8, 0.53, 0.37, 2_800_000, 0.14, 6_000],
  ["Town FI-T-0402", "fi-t-0402", "FI", "Library furniture", ["COPY"], 12, 0.44, 0.39, 900_000, 0.21, 2_500],
  ["Agency SK-B-0150", "sk-b-0150", "SK", "Cleaning services", ["CAP"], 5, 0.5, 0.42, 1_300_000, 0.12, 3_000],
  ["Municipality FR-L-0516", "fr-l-0516", "FR", "Waste collection", ["ELECTION"], 18, 0.38, 0.25, 6_200_000, 0.08, 12_000],
  ["Region GR-A-0034", "gr-a-0034", "GR", "Flood defence works", ["LOANS"], 20, 0.41, 0.2, 11_000_000, 0.07, 28_000],
  ["City DK-A-0109", "dk-a-0109", "DK", "Street furniture", ["COPY"], 16, 0.4, 0.33, 1_200_000, 0.18, 3_000],
];

function series(seed: string, spent: number, deadlineAt: number) {
  const r = rng(hashStr(seed));
  const start = 1, end = Math.max(0.02, 1 - spent);
  return Array.from({ length: 12 }, (_, i) => {
    const k = i / 11;
    const v = start + (end - start) * Math.pow(k, 0.9) + (r() - 0.5) * 0.04;
    return i >= deadlineAt ? 0 : Math.max(0, Math.min(1.02, v));
  });
}

export const ALERTS: Alert[] = ROWS.map(([buyer, slug, country, category, signals, lead, pT, pWin, value, margin, bidCost, wildcard], i) => {
  const ev = Math.round(pT * pWin * value * margin - bidCost);
  const r = rng(hashStr(slug) + 3);
  const spent = 0.35 + r() * 0.5;
  const potName = signals[0] === "LOANS" ? "EIB loan" : signals[0] === "CLIFF" ? "EU RRF allocation" : signals[0] === "CAP" ? "Framework cap" : signals[0] === "ELECTION" ? "Investment plan" : "Own budget";
  const deadlineAt = signals[0] === "CLIFF" ? 11 : 12;
  return {
    id: `a${String(i + 1).padStart(2, "0")}`,
    buyer, slug, country, category, signals, lead, pTender: pT, pWin, value, margin, bidCost, ev, wildcard,
    pot: {
      name: potName,
      spentPct: Math.round(spent * 100),
      deadline: signals[0] === "CLIFF" ? FACTS.rrf.paymentsDue.toUpperCase() : monthLabel(lead + 6 + Math.round(r() * 8), true),
      series: series(slug, spent, deadlineAt),
      deadlineAt: signals[0] === "CLIFF" ? 10 : 11,
    },
    actions: ACTIONS[signals[0]],
  };
});

export const STOPS: Stop[] = [
  { id: "s01", buyer: "Agency PT-0091", slug: "pt-0091", country: "PT", category: "Civil works", signals: ["CLIFF"], reason: "POT EMPTY 31 DEC", emptyAt: 1, ev: -14_000 },
  { id: "s02", buyer: "Region ES-M-0302", slug: "es-m-0302", country: "ES", category: "Digital schools", signals: ["CLIFF"], reason: "POT EMPTY 31 DEC", emptyAt: 1, ev: -11_000 },
  { id: "s03", buyer: "Agency BE-C-0127", slug: "be-c-0127", country: "BE", category: "Printing services", signals: ["CAP"], reason: "CAP 100% USED", emptyAt: 0, ev: -6_000 },
  { id: "s04", buyer: "Province IT-P-0716", slug: "it-p-0716", country: "IT", category: "Rail station works", signals: ["CLIFF"], reason: "POT EMPTY 31 DEC", emptyAt: 1, ev: -22_000 },
  { id: "s05", buyer: "Utility DE-H-0281", slug: "de-h-0281", country: "DE", category: "Metering", signals: ["LOANS"], reason: "LOAN FULLY DRAWN", emptyAt: 4, ev: -9_000 },
  { id: "s06", buyer: "Town FR-N-0099", slug: "fr-n-0099", country: "FR", category: "Event services", signals: ["ELECTION"], reason: "BUDGET FROZEN", emptyAt: 2, ev: -4_000 },
];

/* ---------------- Ledger ---------------- */
export type PotType = "EIB LOAN" | "EU RRF" | "FRAMEWORK CAP" | "OWN BUDGET" | "INVESTMENT PLAN";
export type Prediction = { month: number; p: number; title: string; value: number; signal: SignalKey };
export type Pot = {
  id: string;
  lane: string;
  type: PotType;
  name: string;
  original: number;
  balance: number;
  deadline: string;
  deadlineAt: number | null; // months from now; hard stop
  burn: number; // per month
  capUsed?: number;
  real?: string;
  predicted: Prediction[];
};
export type Ledger = { slug: string; buyer: string; code: string; pots: Pot[] };

const LEDGERS: Ledger[] = [
  {
    slug: "tallinn",
    buyer: "Tallinn",
    code: "EE · CITY",
    pots: [
      {
        id: "eib", lane: "EIB", type: "EIB LOAN", name: FACTS.eib.name, original: FACTS.eib.amount, balance: 46_000_000,
        deadline: "SIGNED " + FACTS.eib.signed.toUpperCase(), deadlineAt: null, burn: 1_900_000, real: `REAL: EIB PROJECT ${FACTS.eib.project}`,
        predicted: [
          { month: 3, p: 0.64, title: "Road works", value: 6_800_000, signal: "LOANS" },
          { month: 9, p: 0.52, title: "Tram depot upgrade", value: 9_200_000, signal: "LOANS" },
          { month: 16, p: 0.38, title: "Street lighting", value: 2_100_000, signal: "LOANS" },
        ],
      },
      {
        id: "rrf", lane: "RRF", type: "EU RRF", name: "Recovery allocation", original: 38_000_000, balance: 1_200_000,
        deadline: FACTS.rrf.paymentsDue.toUpperCase(), deadlineAt: 1, burn: 1_200_000,
        predicted: [],
      },
      {
        id: "cap", lane: "CAP", type: "FRAMEWORK CAP", name: "IT services framework", original: 13_000_000, balance: 3_770_000,
        deadline: "ENDS " + monthLabel(16, true), deadlineAt: null, burn: 520_000, capUsed: 71,
        predicted: [{ month: 7, p: 0.71, title: "IT services re-tender", value: 1_200_000, signal: "CAP" }],
      },
      {
        id: "own", lane: "OWN", type: "OWN BUDGET", name: "Capital budget 2027", original: 12_000_000, balance: 12_000_000,
        deadline: "31 DEC 2027", deadlineAt: 13, burn: 700_000,
        predicted: [
          { month: 5, p: 0.44, title: "School furniture", value: 800_000, signal: "COPY" },
          { month: 11, p: 0.33, title: "Facility cleaning", value: 1_500_000, signal: "BOOK" },
        ],
      },
    ],
  },
  {
    slug: "fr-n-0412",
    buyer: "Municipality FR-N-0412",
    code: "FR · MUNICIPALITY",
    pots: [
      {
        id: "plan", lane: "PLAN", type: "INVESTMENT PLAN", name: "Multi-year investment plan", original: 24_000_000, balance: 24_000_000,
        deadline: "2026-2032", deadlineAt: null, burn: 600_000,
        predicted: [
          { month: 4, p: 0.71, title: "IT advisory services", value: 4_800_000, signal: "ELECTION" },
          { month: 10, p: 0.48, title: "School renovation", value: 7_500_000, signal: "ELECTION" },
        ],
      },
      {
        id: "rrf", lane: "RRF", type: "EU RRF", name: "Recovery allocation", original: 6_000_000, balance: 2_400_000,
        deadline: FACTS.rrf.paymentsDue.toUpperCase(), deadlineAt: 1, burn: 2_400_000,
        predicted: [{ month: 0.5, p: 0.8, title: "Energy retrofit", value: 1_100_000, signal: "CLIFF" }],
      },
      {
        id: "own", lane: "OWN", type: "OWN BUDGET", name: "Operating budget", original: 9_000_000, balance: 6_300_000,
        deadline: "31 DEC 2027", deadlineAt: 13, burn: 480_000,
        predicted: [{ month: 8, p: 0.37, title: "Event services", value: 300_000, signal: "BOOK" }],
      },
    ],
  },
  {
    slug: "pt-0091",
    buyer: "Agency PT-0091",
    code: "PT · AGENCY",
    pots: [
      {
        id: "rrf", lane: "RRF", type: "EU RRF", name: "Recovery allocation", original: 52_000_000, balance: 900_000,
        deadline: FACTS.rrf.paymentsDue.toUpperCase(), deadlineAt: 1, burn: 900_000, predicted: [],
      },
      {
        id: "cap", lane: "CAP", type: "FRAMEWORK CAP", name: "Civil works framework", original: 18_000_000, balance: 0,
        deadline: "ENDS " + monthLabel(9, true), deadlineAt: 0, burn: 0, capUsed: 100, predicted: [],
      },
      {
        id: "own", lane: "OWN", type: "OWN BUDGET", name: "Capital budget 2027", original: 4_000_000, balance: 4_000_000,
        deadline: "31 DEC 2027", deadlineAt: 13, burn: 300_000,
        predicted: [{ month: 9, p: 0.29, title: "Maintenance works", value: 600_000, signal: "BOOK" }],
      },
    ],
  },
];

/** Every buyer in the bid book has a ledger; the three above are hand-made, the rest are generated from the alert. */
export function getLedger(slug: string): Ledger | null {
  const hand = LEDGERS.find((l) => l.slug === slug);
  if (hand) return hand;
  const a = ALERTS.find((x) => x.slug === slug);
  const s = STOPS.find((x) => x.slug === slug);
  const src = a ?? s;
  if (!src) return null;
  const r = rng(hashStr(slug));
  const pots: Pot[] = [];
  const sig = src.signals[0];
  const typeOf: Record<SignalKey, PotType> = { LOANS: "EIB LOAN", CLIFF: "EU RRF", CAP: "FRAMEWORK CAP", ELECTION: "INVESTMENT PLAN", COPY: "OWN BUDGET", BOOK: "OWN BUDGET" };
  const laneOf: Record<PotType, string> = { "EIB LOAN": "LOAN", "EU RRF": "RRF", "FRAMEWORK CAP": "CAP", "OWN BUDGET": "OWN", "INVESTMENT PLAN": "PLAN" };
  const main = typeOf[sig];
  const orig = Math.round((4 + r() * 20)) * 1_000_000;
  const empty = !!s;
  pots.push({
    id: "main", lane: laneOf[main], type: main, name: src.category + " pot", original: orig,
    balance: empty ? Math.round(orig * 0.02) : Math.round(orig * (0.3 + r() * 0.6)),
    deadline: main === "EU RRF" ? FACTS.rrf.paymentsDue.toUpperCase() : monthLabel(14 + Math.round(r() * 8), true),
    deadlineAt: main === "EU RRF" ? 1 : empty ? 0 : null,
    burn: Math.round(orig * 0.04), capUsed: main === "FRAMEWORK CAP" ? (empty ? 100 : 60 + Math.round(r() * 30)) : undefined,
    predicted: a ? [{ month: a.lead, p: a.pTender, title: a.category, value: a.value, signal: sig }] : [],
  });
  if (main !== "OWN BUDGET") {
    const o = Math.round((2 + r() * 8)) * 1_000_000;
    pots.push({
      id: "own", lane: "OWN", type: "OWN BUDGET", name: "Capital budget 2027", original: o, balance: o, deadline: "31 DEC 2027", deadlineAt: 13,
      burn: Math.round(o * 0.05), predicted: [{ month: 9 + Math.round(r() * 8), p: 0.3 + r() * 0.2, title: "Maintenance services", value: Math.round(o * 0.1), signal: "BOOK" }],
    });
  }
  return { slug, buyer: src.buyer, code: `${src.country} · BUYER`, pots };
}
export const LEDGER_SLUGS = Array.from(new Set(["tallinn", "fr-n-0412", "pt-0091", ...ALERTS.map((a) => a.slug), ...STOPS.map((s) => s.slug)]));

export type PotState = "healthy" | "drawing" | "empty";
export function potState(p: Pot): PotState {
  if (p.balance / p.original < 0.05 || (p.deadlineAt !== null && p.deadlineAt <= 0) || p.capUsed === 100) return "empty";
  if (p.predicted.some((x) => x.month <= 6)) return "drawing";
  return "healthy";
}

/* ---------------- Cliff ---------------- */
/** Months shown on the cliff: Dec 2025 .. Mar 2027 (16). Index 8 = Aug 2026, 12 = Dec 2026. */
export const CLIFF_MONTHS = ["DEC", "JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC", "JAN", "FEB", "MAR"];
export const CLIFF_AUG = 8;
export const CLIFF_DEC = 12;
/** Last month inside Viran's data window (Nov 2026); later bars are forecast. */
export const CLIFF_LAST_DATA = 11;
export const CLIFF_AGG = [0.42, 0.45, 0.5, 0.55, 0.6, 0.66, 0.74, 0.86, 1, 0.9, 0.86, 0.82, 0.78, 0.09, 0.07, 0.08];

export type CountryStatus = "BEHIND" | "ON TRACK" | "AHEAD";
export type Country = { code: string; status: CountryStatus; behindPct: number; series: number[] };
const EU27 = ["AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "HU", "IE", "IT", "LV", "LT", "LU", "MT", "NL", "PL", "PT", "RO", "SK", "SI", "ES", "SE"];
export const COUNTRIES: Country[] = EU27.map((code) => {
  const r = rng(hashStr(code) + 11);
  const x = r();
  const status: CountryStatus = x < 0.42 ? "BEHIND" : x < 0.82 ? "ON TRACK" : "AHEAD";
  const surge = status === "BEHIND" ? 1.7 + r() * 0.5 : status === "ON TRACK" ? 1.15 + r() * 0.2 : 0.95;
  const after = status === "BEHIND" ? 0.08 + r() * 0.06 : status === "ON TRACK" ? 0.45 + r() * 0.15 : 0.75 + r() * 0.1;
  const base = 0.35 + r() * 0.1;
  const series = CLIFF_MONTHS.map((_, i) => {
    const n = (r() - 0.5) * 0.06;
    if (i <= CLIFF_AUG) return Math.max(0.05, base + (surge * base - base) * Math.pow(i / CLIFF_AUG, 1.6) + n);
    if (i <= CLIFF_DEC) return Math.max(0.05, surge * base * (1 - (i - CLIFF_AUG) * 0.05) + n);
    return Math.max(0.02, base * after + n * 0.3);
  });
  return { code, status, behindPct: Math.round(status === "BEHIND" ? 30 + r() * 30 : status === "ON TRACK" ? 5 + r() * 15 : r() * 4), series };
});
export const CLIFF_STOPS: Stop[] = [
  ...STOPS.filter((s) => s.signals.includes("CLIFF")),
  { id: "c01", buyer: "Agency RO-B-0451", slug: "ro-b-0451", country: "RO", category: "IT equipment", signals: ["CLIFF"], reason: "POT EMPTY 31 DEC", emptyAt: 1, ev: -8_000 },
];

/* ---------------- Story-only visuals ---------------- */
/** Ch.08 rows: buyer code, signal, EV (K€). Two negatives drop below "don't bid". */
export const BOOK_ROWS: { code: string; signal: SignalKey; ev: number; wildcard?: string }[] = [
  { code: "FR-N-0412", signal: "ELECTION", ev: 182 },
  { code: "PT-0091", signal: "CLIFF", ev: -14 },
  { code: "TALLINN", signal: "LOANS", ev: 140 },
  { code: "ES-R-0217", signal: "CAP", ev: 96, wildcard: "HIRING A PM" },
  { code: "IT-P-0716", signal: "CLIFF", ev: -22 },
  { code: "NL-W-0310", signal: "COPY", ev: 61 },
  { code: "IT-P-1180", signal: "CLIFF", ev: 118 },
];
/** Initial shuffled order for ch.08 (indexes into BOOK_ROWS). */
export const BOOK_SHUFFLE = [1, 5, 2, 4, 0, 6, 3];

/** Ch.07 town graph, precomputed (jittered hex lattice; BFS distance from origin, -1 = beyond reach). */
export const CASCADE: { pts: [number, number][]; edges: [number, number][]; origin: number; dist: number[]; parent: number[] } = {"pts":[[107,79],[207,64],[310,71],[392,76],[495,71],[585,73],[680,64],[163,145],[263,130],[355,139],[453,147],[524,140],[637,144],[722,142],[131,219],[209,206],[313,206],[387,206],[486,205],[591,211],[678,218],[155,275],[260,280],[348,273],[453,270],[531,277],[630,289],[718,273],[118,345],[208,348],[300,351],[399,344],[499,349],[589,353],[675,350],[166,424],[269,418],[355,415],[444,417],[530,418],[634,428],[708,427]],"edges":[[0,7],[1,2],[1,8],[2,3],[2,8],[2,9],[3,4],[3,9],[3,10],[4,5],[4,10],[4,11],[5,6],[5,11],[5,12],[6,12],[7,8],[8,9],[8,15],[8,16],[9,10],[9,16],[9,17],[10,11],[10,17],[10,18],[11,12],[11,19],[12,19],[12,20],[13,20],[14,21],[15,16],[15,21],[15,22],[16,17],[16,22],[16,23],[17,18],[17,23],[18,19],[18,24],[18,25],[19,20],[20,26],[20,27],[21,22],[21,28],[22,23],[22,29],[22,30],[23,24],[23,30],[23,31],[24,25],[24,31],[24,32],[25,26],[25,32],[25,33],[26,27],[26,33],[26,34],[27,34],[28,29],[28,35],[29,30],[29,35],[29,36],[30,31],[30,36],[30,37],[31,32],[31,37],[31,38],[32,33],[32,38],[32,39],[33,34],[33,39],[33,40],[34,40],[34,41],[35,36],[36,37],[37,38],[38,39],[39,40],[40,41]],"origin":15,"dist":[3,2,2,3,4,-1,-1,2,1,2,3,4,-1,-1,2,0,1,2,3,4,-1,1,1,2,3,4,-1,-1,2,2,2,3,4,-1,-1,3,3,3,4,-1,-1,-1],"parent":[7,8,8,2,3,4,5,8,15,8,9,10,11,20,21,-1,15,16,17,18,19,15,15,16,23,18,25,20,21,22,22,23,24,25,26,28,29,30,31,32,33,34]};
