"use client";
import { useEffect } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { Chapter, ProgressRail } from "./Chapter";
import { Opening } from "./visuals";
import { Timed, GrantVs, RecordScale, BlindTest, HonestChances, ModelInputs, Verdicts, AlertWhy, RealBook, type Verdict } from "./visuals2";
import { Visual3D } from "./Visual3D";
import { REAL_ALERTS, REAL_BUYERS, REAL_CASES, REAL_META } from "@/data/real";
import { REAL_GRANTS } from "@/data/real/grants";
import { MODEL, isFound } from "@/data/model";
import { SCORED, STOPS, MARGIN, BID_COST, TUNE, TUNE_LEAD, HORIZON, LEADS, fmtMonth, FEATURE_PLAIN } from "@/lib/real";
import { useReducedMotion, useWebGL } from "@/lib/hooks";

const StoryCanvas = dynamic(() => import("@/components/three/StoryCanvas"), { ssr: false });

/** The richest real buyer to open on: a live alert plus a past hit, else a live alert plus any past check, else the top alert by expected €. */
const FEATURED_BUYER = (() => {
  const live = Object.entries(REAL_BUYERS).filter(([, b]) => b.alerts.length > 0 && b.cases.length > 0);
  const hit = live.find(([slug]) => REAL_CASES.cases.some((c) => c.buyer_slug === slug && c.outcome === "hit"));
  const any = [...live].sort((a, b) => b[1].notice_count - a[1].notice_count)[0];
  const top = [...SCORED].sort((a, b) => (b.ev ?? -Infinity) - (a.ev ?? -Infinity))[0];
  return (hit ?? any)?.[0] ?? top.buyer_slug;
})();

const pct = (v: number | null | undefined, d = 0) => (v == null ? "—" : `${(v * 100).toFixed(d)}%`);
const M = (v: number) => (v >= 1e6 ? `${(v / 1e6).toFixed(2)}M` : `${Math.round(v / 1e3)}k`);
const n0 = (v: number) => v.toLocaleString("en");

/* ---- Ch 2: we rebuilt the record (meta.json, grants.json, model.json dataset_labels) */
const DATASET = REAL_META.dataset.notices;
const TED = (REAL_META.sources as { record_notices?: number } | undefined)?.record_notices ?? 0;
const GH = REAL_GRANTS.headline;
const BZP = GH.bzp_notices, GRANTS = GH.projects_scored;
/** The backtest runs on the TED record: how many times the organisers' dataset it is. */
const RATIO = Math.round(TED / DATASET);
/** What the product is built on: TED + Poland's tender portal, per organisers' notice (the test itself runs on TED only: RATIO). */
const RATIO_ALL = Math.round((TED + BZP) / DATASET);
/** "2017–2026": first year of the TED archive (model.json protocol note) to the last live notice (meta.json). */
const RECORD_YEARS = `${MODEL.protocol.archive.note.match(/TED archive \w+ (\d{4})/)?.[1] ?? ""}–${(REAL_META.sources as { live?: { last: string } }).live?.last.slice(0, 4) ?? ""}`;

/* ---- Ch 3: the blind test (model.json) + real dated cases (cases.json) */
/* Headline: the 3-month window backtest by how far ahead (horizon.json), selected test data. */
const H18 = HORIZON.leads[TUNE_LEAD];
const FAR = TUNE_LEAD; // the furthest lead with the full table
const TOP100 = Math.round((H18?.model.p100 ?? 0) * 100);
const AHEAD = LEADS.map((l) => ({ months: Number(l), of100: Math.round(HORIZON.leads[l].model.p100 * 100) }));
const SCOPE_INFO = [
  `Right = the buyer published a tender in that category within the ${HORIZON.window_months} months we pointed at.`,
  `Tested on ${HORIZON.n_test_months} months (${fmtMonth(HORIZON.tests[0].slice(0, 7))} – ${fmtMonth(HORIZON.tests[1].slice(0, 7))}) the model never saw: each was predicted using only earlier months.`,
  `Scored: every buyer + category with a tender in the ${HORIZON.lookback_months} months before the prediction date.`,
  "This is an MVP and the data does not cover everything yet: the point is to show the data can work.",
].filter(Boolean).join("\n");
/** One hit whose signal and call titles plainly match (shared word stems after the category), one false alarm, one miss. */
const stems = (s: string | null | undefined) => new Set((s ?? "").split(" – ").slice(2).join(" ").toLowerCase().split(/[^\p{L}]+/u).filter((w) => w.length >= 5).map((w) => w.slice(0, 5)));
const overlap = (c: (typeof REAL_CASES.cases)[number]) => { const a = stems(c.signal?.title), b = stems(c.tender?.title); return [...a].filter((w) => b.has(w)).length + ((c.signal?.title ?? "").split(" – ")[1] === (c.tender?.title ?? "").split(" – ")[1] ? 0.5 : 0); };
const BY = (o: string) => REAL_CASES.cases.filter((c) => c.outcome === o);
const HIT = [...BY("hit")].filter((c) => c.signal?.url && c.tender?.url).sort((a, b) => overlap(b) - overlap(a))[0];
const SHOW_CASES = [HIT, BY("false_alarm")[0], BY("missed")[0]].filter((c) => !!c);
const CASE_COUNTS = `1 of ${BY("hit").length} hits · 1 of ${BY("false_alarm").length} false alarms · 1 of ${BY("missed").length} misses`;

/* ---- Ch 4: grant -> tender (grants.json; real windows only) */


/* ---- Ch 6: every source takes the same test (model.json tested_sources + the two found ones) */
const TS = MODEL.tested_sources;
const tsRow = (key: string, metric: (d: string) => string | undefined): Verdict | null => {
  const s = TS.find((r) => r.key === key);
  return s ? { label: s.label.replace(/\s*\(.*\)\s*/, "").replace(/ annual /, " "), metric: metric(s.detail) ?? "", found: isFound(s.verdict) } : null;
};
const VERDICTS: Verdict[] = [
  { label: "Polish government grants", metric: `${pct(GH.within_18m)} get a tender within 18 months`, found: true },
  tsRow("pl_plans", () => "no gain in accuracy"),
  tsRow("eib", () => "tenders didn't move after a loan"),
  tsRow("cohesion", () => "tenders didn't move when a project starts"),
  tsRow("rrf", () => "no link to EU-funded tenders"),
].filter((v): v is Verdict => !!v);

/* ---- Ch 7: one real alert, its 3 reasons and the notices behind them (alerts.json) */
/** The showcase alert: its top reason is a real signal (a planned purchase, a contract running out or a cancelled tender), with 2 notice links. */
const SIGNAL_REASON = /^(Planned-purchase notice|A contract ends|Cancelled a procedure)/;
const WHY_ALERT = SCORED.find((a) => (a.reasons?.length ?? 0) >= 3 && SIGNAL_REASON.test(a.reasons![0].text) && a.evidence.filter((e) => e.url && !/^Last award/.test(e.what)).length >= 2)
  ?? SCORED.find((a) => (a.reasons?.length ?? 0) >= 3 && a.reasons!.some((r) => SIGNAL_REASON.test(r.text)) && a.evidence.filter((e) => e.url).length >= 2)
  ?? SCORED[0];
/** Calibration (model.json): predicted chance vs share that happened, per group. */
const CAL = MODEL.calibration.filter((b) => b.predicted != null && b.observed != null).map((b) => ({ predicted: b.predicted!, observed: b.observed! }));
const WHY_EVIDENCE = (() => {
  const ev = WHY_ALERT.evidence.filter((e) => e.url && !/^Last award/.test(e.what));
  const pin = ev.filter((e) => /^Prior information/.test(e.what)).at(-1);
  const canc = ev.filter((e) => /^Cancel/i.test(e.what)).at(-1);
  const call = ev.filter((e) => /^Call for tenders/.test(e.what)).at(-1);
  return [pin, canc, call, ...ev].filter((e, i, a): e is NonNullable<typeof e> => !!e && a.indexOf(e) === i).slice(0, 2);
})();
/* ---- How the model works: the inputs that weigh most (model.json features), plain words */
const TOP_INPUTS = [...MODEL.features].sort((a, b) => Math.abs(b.coef) - Math.abs(a.coef)).slice(0, 7).map((f) => ({ label: FEATURE_PLAIN[f.key] ?? f.label, w: f.coef }));
const MODEL_INFO = [
  "Logistic regression: score = intercept + the sum of weight × input; chance = 1 ÷ (1 + e^−score).",
  "Inputs are counts (on a log scale), recency and yes/no signals, each standardised; bars show the weight on that scale.",
  "Inputs that move together share the work: the buyer's all-time total gets a negative weight because its recent activity already carries most of the signal.",
  `One model per lead time, each trained only on months before the test month. All ${MODEL.features.length} inputs are listed on /proof.`,
].join("\n");

/* ---- Ch 8: the real bid book (lib/real.ts expected €) */
/** Showcase rows under the value cap, so the amounts are the buyers' own values. */
const BOOK = [...SCORED].filter((a) => a.ev !== null && a.ev > 0 && !a.capped).sort((a, b) => (b.ev ?? 0) - (a.ev ?? 0)).slice(0, 6);

const LINKS = [
  { href: `/ledger/${FEATURED_BUYER}`, title: "A buyer", meta: "Real notices, a live alert and a past check" },
  { href: "/grants", title: "Grant → tender", meta: "Polish grants and the tenders that follow them" },
  { href: "/proof", title: "Proof", meta: "How well it predicts, and the ideas that failed" },
];
const CHAPTERS = ["The problem", "Follow the money", "The test", "The data", "Honest chances", "Add a source", "How the model works", "Every alert shows why", "The bid book"];

/** The story: 9 full-screen chapters whose visuals autoplay on entry, then the way in. */
export function Story() {
  const gl = useWebGL();
  const reduced = useReducedMotion();
  // Settle on a whole chapter when scrolling stops, so a section is never left half-scrolled
  // (its own label off-screen and the next chapter's label showing at the bottom).
  useEffect(() => {
    let timer = 0;
    let anchor = window.scrollY;
    const settle = () => {
      const vh = window.innerHeight;
      const y = window.scrollY;
      const tops = Array.from(document.querySelectorAll<HTMLElement>("[data-chapter]")).map((el) => el.getBoundingClientRect().top + y);
      const enter = document.getElementById("enter");
      if (enter) tops.push(Math.min(enter.getBoundingClientRect().top + y, document.documentElement.scrollHeight - vh));
      const last = tops.length - 1;
      const dir = y - anchor;
      anchor = y;
      for (let i = 0; i < last; i++) {
        if (y >= tops[i] - 1 && y < tops[i + 1]) {
          const d0 = y - tops[i], d1 = tops[i + 1] - y;
          if (d0 < 2) return;
          const near = d0 <= d1 ? tops[i] : tops[i + 1];
          // follow the direction of the scroll once it moved a fair way; otherwise go to the nearest chapter
          // a long scroll that stopped just short of the next chapter still lands on it
          const target = dir > vh * 0.5 && d1 < vh * 0.35 ? tops[i + 1] : dir < -vh * 0.5 && d0 < vh * 0.35 ? tops[i] : near;
          anchor = target;
          if (Math.abs(target - y) > 2) window.scrollTo({ top: target, behavior: "smooth" });
          return;
        }
      }
    };
    const on = () => { clearTimeout(timer); timer = window.setTimeout(settle, 380); };
    window.addEventListener("scroll", on, { passive: true });
    return () => { window.removeEventListener("scroll", on); clearTimeout(timer); };
  }, []);
  return (
    <>
      {gl && !reduced && <StoryCanvas />}
      <ProgressRail labels={CHAPTERS} />
      <Chapter id="ch-1" index={1} gate three kicker="The problem" title={"Suppliers arrive\ntoo late."}
        sentence="They find a tender the day it is published, with about a month to answer. The buyer decided to buy months earlier."
        note="Illustration"
        visual={(c) => (
          <Visual3D scene="opening" {...c} label="A budget set aside drains into tenders months before the notice is published; suppliers usually arrive on publication day."
            pins={[{ text: "Buyer starts planning · months before", tone: "flow", side: "down" }, { text: "Published · about a month to answer", side: "up" }, { text: "Budget set aside", side: "up" }]}
            fallback={<Timed clock={c} dur={8} render={(p) => <Opening p={p} />} />} />
        )} />
      <Chapter id="ch-2" index={2} kicker="The idea · follow the money" title={"Follow the\nmoney. The\ntender follows\nthe grant."}
        sentence={`When Poland awards a local grant, a tender for that project usually follows. We matched ${n0(GRANTS)} grants to Poland's tender portal.`}
        link={{ href: "/grants", label: "Grant → tender, in detail ↗" }}
        note="Real data · Poland's tender portal"
        visual={(c) => (
          <GrantVs clock={c} after={GH.within_18m} afterLabel="got a tender within 18 months" before={GH.before_12m} beforeLabel="in the year before the grant"
            lag={`Typically ${GH.median_lag_months} months after the grant`} foot={`${n0(GRANTS)} Polish government grants · ${REAL_GRANTS.period.grants.replace(/(\d{4})-\d\d/g, "$1").replace(" to ", "–")} · matched on ${Math.round(BZP / 1e3)}k notices from Poland's tender portal`} />
        )} />
      <Chapter id="ch-3" index={3} kicker="Proof · tested on real data" title={`${TOP100} of our\ntop 100 came\ntrue, ${FAR}\nmonths ahead.`}
        sentence={`Tested on ${(TED / 1e6).toFixed(2)}M real EU notices, ${RATIO}× the organisers' dataset. Right = a tender within the predicted ${HORIZON.window_months} months.`}
        link={{ href: "/proof", label: "The full test ↗" }}
        note="Real results · TED"
        visual={(c) => <BlindTest clock={c} ahead={AHEAD} cases={SHOW_CASES} counts={CASE_COUNTS} info={SCOPE_INFO} />} />
      <Chapter id="ch-4" index={4} kicker="Proof · real data, at scale" title={`Built on\n${((TED + BZP) / 1e6).toFixed(1)}M real\nnotices.`}
        sentence={`Every EU notice from ${RECORD_YEARS.replace("–", " to ")} for the same buyers, plus Poland's national tender portal: ${RATIO_ALL}× the organisers' dataset.`}
        note="Real data"
        visual={(c) => (
          <RecordScale clock={c} dataset={DATASET} ratio={RATIO_ALL} foot={`+ ${n0(GRANTS)} Polish government grants (chapter 2)`} parts={[
            { label: `TED, the EU's tender site · ${RECORD_YEARS}`, n: TED, fill: "#0E8A57" },
            { label: "Poland's tender portal", n: BZP, fill: "#1DBF73" },
          ]} />
        )} />
      <Chapter id="ch-5" index={5} kicker="Proof · honest chances" title={"When we say\n30%, about\n30% happen."}
        sentence="We grouped every prediction by the chance we gave it, then counted how many really happened."
        link={{ href: "/proof", label: "The full test ↗" }}
        note="Real results · TED"
        visual={(c) => <HonestChances clock={c} bins={CAL} note="The chance is for a tender in the predicted month, tested on months the model never saw." tune={TUNE} tuneLead={Number(TUNE_LEAD)} />} />
      <Chapter id="ch-6" index={6} kicker="Clear method" title={"One simple\nformula.\nNo black box."}
        sentence={`A logistic regression over ${MODEL.features.length} plain inputs, trained on what really happened in earlier months, so its chances match reality.`}
        link={{ href: "/proof", label: "How the model works ↗" }}
        note="Real model"
        visual={(c) => <ModelInputs clock={c} inputs={TOP_INPUTS} total={MODEL.features.length} info={MODEL_INFO} />} />
      <Chapter id="ch-7" index={7} kicker="Creativity · repeatable" title={"Add a new\nsource.\nWe test if\nit helps."}
        sentence="Plug in any new data and it runs through the same test on past months."
        link={{ href: "/proof", label: "Every test ↗" }}
        note="Real results"
        visual={(c) => <Verdicts clock={c} rows={VERDICTS} />} />
      <Chapter id="ch-8" index={8} kicker="Clear reasons" title={"Every alert\nshows why."}
        sentence="Every alert lists its 3 reasons and the notices behind them."
        link={{ href: `/app?alert=${WHY_ALERT.id}`, label: "Open this alert ↗" }}
        note="Real alert"
        visual={(c) => <AlertWhy clock={c} a={WHY_ALERT} evidence={WHY_EVIDENCE} />} />
      <Chapter id="ch-9" index={9} kicker="Bonus · how a supplier wins" title={"Ranked by the\n€ you can win."}
        sentence={`${REAL_ALERTS.alerts.length} tenders coming on real buyers, ranked by the € you could earn: the chance it comes, and your chance to win against last time's bidders.`}
        link={{ href: "/app", label: "Open the bid book ↗" }}
        note="Real alerts"
        visual={(c) => <RealBook clock={c} rows={BOOK} stops={STOPS.slice(0, 2)} stopCount={STOPS.length} margin={MARGIN} bidCost={BID_COST} />} />

      <section id="enter" aria-labelledby="enter-title" className="relative z-[1] bg-paper">
        <h2 id="enter-title" className="sr-only">Enter the product</h2>
        <Link href="/app" data-ink className="group block bg-ink text-paper transition-colors duration-[240ms] hover:bg-flow focus-visible:outline-offset-[-4px]">
          <span className="page flex min-h-[220px] flex-col justify-center gap-4 py-10">
            <span className="t-meta text-paper/70">Try it · the supplier&apos;s view</span>
            <span className="flex items-center justify-between gap-6">
              <span className="t-display transition-transform duration-[240ms] ease-[var(--ease-out)] group-hover:translate-x-3">Open the bid book</span>
              <span aria-hidden="true" className="t-display transition-transform duration-[240ms] group-hover:translate-x-2">→</span>
            </span>
            <span className="t-lead text-paper/80">{REAL_ALERTS.alerts.length} alerts on real buyers and {REAL_ALERTS.stops.length} places not to bid, ranked by the € you can expect to win.</span>
          </span>
        </Link>
        <ul className="page grid md:grid-cols-3">
          {LINKS.map((l, i) => (
            <li key={l.href} className={`border-b border-line ${i > 0 ? "md:border-l" : ""}`}>
              <Link href={l.href} className="group flex min-h-[120px] flex-col justify-center gap-2 py-6 transition-colors duration-[240ms] hover:bg-wash md:px-6">
                <span className="t-h3 transition-transform duration-[240ms] ease-[var(--ease-out)] group-hover:translate-x-2">{l.title} <span aria-hidden="true">→</span></span>
                <span className="t-meta text-ink-2">{l.meta}</span>
              </Link>
            </li>
          ))}
        </ul>
        <footer className="page flex flex-wrap justify-between gap-2 py-8">
          <p className="t-meta text-ink-2">Drawdown · Viran PromptHack 05 · Chapters 2–9: real measurements · Chapter 1: illustration</p>
          <p className="t-meta text-ink-2">Sources: Viran&apos;s dataset · TED {RECORD_YEARS} · Polish grants (Polski Ład) and the BZP portal · tested and left out: Polish procurement plans, EIB loans, Kohesio, RRF payments</p>
        </footer>
      </section>
    </>
  );
}
