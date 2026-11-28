"use client";
import { useEffect } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { Chapter, ProgressRail } from "./Chapter";
import { Opening, CliffBars, LoanToTenders, CapGauge, CopyCascade, BookSort } from "./visuals";
import { ElectionClock, ProofLoop, Timed } from "./visuals2";
import { Visual3D } from "./Visual3D";
import { FACTS } from "@/data/facts";
import { ALERTS, STOPS } from "@/data/sim";
import { useReducedMotion, useWebGL } from "@/lib/hooks";

const StoryCanvas = dynamic(() => import("@/components/three/StoryCanvas"), { ssr: false });

const LINKS = [
  { href: "/ledger/fr-n-0412", title: "Buyer funds", meta: "One buyer's money, fund by fund" },
  { href: "/cliff", title: "EU deadline", meta: "The 31 Dec 2026 cliff, country by country" },
  { href: "/proof", title: "Proof", meta: "How the forecasts will be scored" },
];
const CHAPTERS = ["The problem", "EU deadline", "Bank loans", "Spending limits", "New councils", "Neighbours", "The bid book", "Proof"];

/** Legend swatch: a tiny square, or a hatch / dot / sheet glyph. */
function Sw({ k }: { k: "grey" | "green" | "black" | "stop" | "coin" | "sheet" | "band" | "line" }) {
  if (k === "sheet") return <svg width="10" height="13" aria-hidden="true"><rect x="0.5" y="0.5" width="9" height="12" fill="#fff" stroke="#0A0A0A" /><rect x="0.5" y="0.5" width="9" height="3" fill="#0A0A0A" /></svg>;
  if (k === "coin") return <svg width="14" height="10" aria-hidden="true"><ellipse cx="7" cy="6" rx="6" ry="3.4" fill="#d9dbdd" stroke="#6b6f72" /><ellipse cx="7" cy="4.2" rx="6" ry="3.2" fill="#f2f3f4" stroke="#6b6f72" /></svg>;
  if (k === "line") return <span aria-hidden="true" className="inline-block h-px w-4 bg-ink" />;
  const cls = { grey: "bg-[#c9cbcd]", green: "bg-flow-bright", black: "bg-[#2b2d2f]", stop: "hatch-stop border border-stop", band: "bg-flow-wash border border-flow-bright" }[k];
  return <span aria-hidden="true" className={`inline-block size-3 ${cls}`} />;
}
function L({ k, children }: { k: Parameters<typeof Sw>[0]["k"]; children: React.ReactNode }) {
  return <span className="inline-flex items-center gap-1.5"><Sw k={k} />{children}</span>;
}

/** The story: 8 full-screen chapters whose visuals autoplay on entry, then the way in. */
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
        sentence="They find a tender the day it is published, with 35 days to answer. The money behind it started moving 9 months earlier."
        note="Simulated fund"
        legend={<><L k="coin">Coins = a buyer&apos;s public money</L><L k="sheet">Sheet = the published tender</L><L k="line">Line = time</L></>}
        visual={(c) => (
          <Visual3D scene="opening" {...c} label="A fund of public money drains into tenders months before the notice is published; suppliers usually arrive on publication day."
            pins={[{ text: "Money starts moving · 9 months before", tone: "flow", side: "down" }, { text: "Published · 35 days to answer", side: "up" }]}
            fallback={<Timed clock={c} dur={8} render={(p) => <Opening p={p} />} />} />
        )} />
      <Chapter id="ch-2" index={2} three kicker="Signal 1 · EU deadline" title={"Surge,\nthen cliff."}
        sentence={`The EU's post-COVID recovery fund must be paid out by ${FACTS.rrf.paymentsDue}. Countries behind on spending rush to tender, then stop.`}
        note="Simulated volumes"
        legend={<><span>Stack = one country, one month</span><L k="grey">Normal month</L><L k="green">Deadline rush</L><L k="stop">No EU money left</L></>}
        visual={(c) => (
          <Visual3D scene="cliff" {...c} label="Coin stacks per country and month grow toward August 2026, stay high to 31 December, then drop to red hatched zero."
            pins={[{ text: `${FACTS.rrf.targetsDue} · targets due`, side: "down" }, { text: `${FACTS.rrf.paymentsDue} · money stops`, tone: "stop", side: "right" }]}
            fallback={<Timed clock={c} dur={7} render={(p) => <CliffBars p={p} />} />} />
        )} />
      <Chapter id="ch-3" index={3} three kicker="Signal 2 · Follow the loans" title={"Loan signed.\nTenders follow."}
        sentence="The European Investment Bank, the EU's bank, publishes every public loan. Once it is signed, the borrower tenders the works 6-24 months later."
        link={{ href: "/ledger/tallinn", label: "Real case: Tallinn ↗" }}
        note="Real loan · illustrative timing"
        legend={<><L k="coin">Coins = the loan</L><L k="sheet">Sheets = tenders it pays for</L><L k="band">When they are expected</L></>}
        visual={(c) => (
          <Visual3D scene="loan" {...c} label="A European Investment Bank loan pours into Tallinn's fund; tenders emerge 6 to 24 months later."
            pins={[{ text: <>Real: Tallinn · {FACTS.eib.amountLabel} bank loan · signed {FACTS.eib.signed}</>, side: "right", phoneSide: "up" }, { text: "Tenders · 6–24 months later", tone: "flow", side: "down" }]}
            fallback={<Timed clock={c} dur={8} render={(p) => <LoanToTenders p={p} />} />} />
        )} />
      <Chapter id="ch-4" index={4} three kicker="Signal 3 · Contracts end early" title={"Money runs\nout first."}
        sentence="Every multi-year contract must state a spending limit. Once it is used up, the buyer must re-tender, months before the end date."
        tag={`EU court ruling ${FACTS.c2320.case} · ${FACTS.c2320.judgment}`}
        note="Simulated contract"
        legend={<><span>Tile = one month of the contract</span><L k="black">Month paid</L><L k="stop">Months that will never be used</L></>}
        visual={(c) => (
          <Visual3D scene="cap" {...c} label="A contract's money runs out at month 15 of a 24-month calendar: the re-tender comes 9 months early."
            pins={[{ text: "⊘ Limit used up", tone: "stop", side: "left" }, { text: "Contract end date", side: "up" }, { text: "Re-tender · 9 months early", tone: "flow", side: "up" }]}
            fallback={<Timed clock={c} dur={8} render={(p) => <CapGauge p={p} />} />} />
        )} />
      <Chapter id="ch-5" index={5} kicker="Signal 4 · Election clock" title={"New council,\nnew tenders."}
        sentence={`After France's municipal elections (${FACTS.frenchElections.rounds}), new councils buy in a set order: studies first, then their investment plan.`}
        legend={<><L k="sheet">Sheet = a tender</L><span>Box height = how much they buy</span></>}
        visual={(c) => <ElectionClock clock={c} />} />
      <Chapter id="ch-6" index={6} three kicker="Signal 5 · Buyers copy buyers" title={"Neighbours\nbuy next."}
        sentence="When one town buys something new and it works, its neighbours buy the same within 6-18 months, even if they never bought it before."
        note="Simulated towns"
        legend={<><L k="coin">Stack = one town</L><L k="green">Has tendered it</L><L k="sheet">Its tender</L><span>Lines link neighbours</span></>}
        visual={(c) => (
          <Visual3D scene="cascade" {...c} label="A purchase spreads from a first town to its neighbours, wave by wave, each town publishing a similar tender."
            pins={[{ text: "First buyer", side: "down" }, { text: "+6 months", tone: "flow", side: "up" }, { text: "+18 months", tone: "flow", side: "up" }]}
            fallback={<Timed clock={c} dur={7} render={(p) => <CopyCascade p={p} />} />} />
        )} />
      <Chapter id="ch-7" index={7} kicker="Signal 6 · The bid book" title={"Ranked by\nwhat you win."}
        sentence="Every alert gets the € you can expect to win, after the odds and the cost of bidding. Some say: don't bid here."
        note="Simulated alerts"
        legend={<><L k="green">€ you can expect to win</L><L k="stop">Expected loss: the money is gone</L></>}
        visual={(c) => <Timed clock={c} dur={6.5} hold={3.5} render={(p) => <BookSort p={p} />} />} />
      <Chapter id="ch-8" index={8} kicker="Proof" title={"Self\u2011improving.\nTested on\nthe past."}
        sentence="We replay the past a month at a time. Drawdown only sees data up to a cut-off, its forecasts are checked against what really happened, and it learns from its misses before the next month."
        note="Results not in yet"
        legend={<><L k="black">Data Drawdown has seen</L><L k="green">Month being scored</L><span>Hatched = hidden / not measured yet</span></>}
        visual={(c) => <ProofLoop clock={c} />} />

      <section id="enter" aria-labelledby="enter-title" className="relative z-[1] bg-paper">
        <h2 id="enter-title" className="sr-only">Enter the product</h2>
        <Link href="/app" data-ink className="group block bg-ink text-paper transition-colors duration-[240ms] hover:bg-flow focus-visible:outline-offset-[-4px]">
          <span className="page flex min-h-[220px] flex-col justify-center gap-4 py-10">
            <span className="t-meta text-paper/70">Try it · the supplier&apos;s view</span>
            <span className="flex items-center justify-between gap-6">
              <span className="t-display transition-transform duration-[240ms] ease-[var(--ease-out)] group-hover:translate-x-3">Open the bid book</span>
              <span aria-hidden="true" className="t-display transition-transform duration-[240ms] group-hover:translate-x-2">→</span>
            </span>
            <span className="t-lead text-paper/80">{ALERTS.length} tenders worth bidding on and {STOPS.length} places to stop bidding, ranked by the € you can expect to win.</span>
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
          <p className="t-meta text-ink-2">Drawdown · Viran PromptHack 05 · All buyers and numbers simulated unless marked real</p>
          <p className="t-meta text-ink-2">Real facts used: EU recovery fund deadlines · Tallinn&apos;s €100M bank loan · 2021 EU court ruling on contract limits · French municipal elections · Viran&apos;s dataset</p>
        </footer>
      </section>
    </>
  );
}
