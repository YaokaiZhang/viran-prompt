"use client";
import Link from "next/link";
import dynamic from "next/dynamic";
import { Chapter, ProgressRail } from "./Chapter";
import { Opening, CliffBars, LoanToTenders, CapGauge, CopyCascade, BookSort } from "./visuals";
import { ElectionClock, ProofLoop, Timed } from "./visuals2";
import { Visual3D } from "./Visual3D";
import { FACTS } from "@/data/facts";
import { useReducedMotion, useWebGL } from "@/lib/hooks";

const StoryCanvas = dynamic(() => import("@/components/three/StoryCanvas"), { ssr: false });

const LINKS = [
  { href: "/app", title: "Bid book", meta: "Ranked alerts" },
  { href: "/ledger/fr-n-0412", title: "Ledger", meta: "Pots of one buyer" },
  { href: "/cliff", title: "Cliff", meta: "EU money deadline" },
  { href: "/proof", title: "Proof", meta: "Scorecard" },
];

/** The story: 8 full-screen chapters whose visuals autoplay on entry, then the way in. */
export function Story({ hash, frozen }: { hash: string; frozen: string }) {
  const gl = useWebGL();
  const reduced = useReducedMotion();
  return (
    <>
      {gl && !reduced && <StoryCanvas />}
      <ProgressRail count={8} />
      <Chapter id="ch-1" index={1} gate three kicker="The problem → the shift" title={"Too late.\nWatch the money."}
        sentence="Suppliers meet a tender the day it is published. The money behind it started moving months earlier."
        note="Simulated pot"
        visual={(c) => (
          <Visual3D scene="opening" {...c} label="A pot of money drains into tender sheets months before the notice is published; suppliers usually arrive on publication day."
            pins={[{ text: "Money moves · −9 mo", tone: "flow", side: "down" }, { text: "Published · 35 days left", side: "up" }]}
            fallback={<Timed clock={c} dur={8} render={(p) => <Opening p={p} />} />} />
        )} />
      <Chapter id="ch-2" index={2} three kicker="Signal 1 · EU-money cliff" title={"Surge,\nthen cliff."}
        sentence={`EU recovery targets were due ${FACTS.rrf.targetsDue}, payments by ${FACTS.rrf.paymentsDue}: late spenders rush, then stop.`}
        note="Simulated volumes"
        visual={(c) => (
          <Visual3D scene="cliff" {...c} label="Coin stacks per country and month grow toward August 2026, stay high to 31 December, then drop to red hatched zero."
            pins={[{ text: "31 Aug · targets", side: "down" }, { text: "31 Dec · the cliff", tone: "stop", side: "right" }]}
            fallback={<Timed clock={c} dur={7} render={(p) => <CliffBars p={p} />} />} />
        )} />
      <Chapter id="ch-3" index={3} three kicker="Signal 2 · Follow the loans" title={"Loan signed.\nTenders follow."}
        sentence="The EIB publishes public projects before it lends; a signed loan means tenders 6-24 months later."
        link={{ href: "/ledger/tallinn", label: "Tallinn case file ↗" }}
        note="Real loan · illustrative timing"
        visual={(c) => (
          <Visual3D scene="loan" {...c} label="An EIB loan pours into Tallinn's pot; tenders emerge 6 to 24 months later."
            pins={[{ text: <>EIB {FACTS.eib.project} · {FACTS.eib.amountLabel} · signed {FACTS.eib.signed}</>, side: "up" }, { text: "Tenders +6–24 mo", tone: "flow", side: "down" }, { text: "Tallinn", side: "left", phoneSide: "down", tone: "mute" }]}
            fallback={<Timed clock={c} dur={8} render={(p) => <LoanToTenders p={p} />} />} />
        )} />
      <Chapter id="ch-4" index={4} three kicker="Signal 3 · Contracts end early" title={"The cap runs\nout first."}
        sentence={`Since the ${FACTS.c2320.case} ruling every framework states a cap; once spent, the contract is over, whatever the date.`}
        note="Simulated contract"
        visual={(c) => (
          <Visual3D scene="cap" {...c} label="A framework's pot of money empties at month 15 of a 24-month calendar: the re-tender comes 9 months early."
            pins={[{ text: "⊘ Cap 100% used", tone: "stop", side: "left" }, { text: "Calendar end", side: "up" }, { text: "Re-tender · 9 mo early", tone: "flow", side: "up" }]}
            fallback={<Timed clock={c} dur={8} render={(p) => <CapGauge p={p} />} />} />
        )} />
      <Chapter id="ch-5" index={5} kicker="Signal 4 · Election clock" title={"New council,\nnew list."}
        sentence={`After the French municipal elections of ${FACTS.frenchElections.rounds}, new councils buy in a set order.`}
        visual={(c) => <ElectionClock clock={c} />} />
      <Chapter id="ch-6" index={6} three kicker="Signal 5 · Buyers copy buyers" title={"Neighbours\nbuy next."}
        sentence="When one town buys something new and it works, neighbours follow within 6-18 months. No purchase history needed."
        note="Simulated towns"
        visual={(c) => (
          <Visual3D scene="cascade" {...c} label="A purchase spreads from a first town to its neighbours, wave by wave, each town publishing a similar tender."
            pins={[{ text: "First buyer", side: "down" }, { text: "+6 mo", tone: "flow", side: "up" }, { text: "+18 mo", tone: "flow", side: "up" }]}
            fallback={<Timed clock={c} dur={7} render={(p) => <CopyCascade p={p} />} />} />
        )} />
      <Chapter id="ch-7" index={7} kicker="Signal 6 · The bid book" title={"Ranked by what\nit's worth."}
        sentence="Each alert is scored as expected value, and some say: don't bid here."
        note="Simulated alerts"
        visual={(c) => <Timed clock={c} dur={6.5} hold={3.5} render={(p) => <BookSort p={p} />} />} />
      <Chapter id="ch-8" index={8} kicker="Proof" title={"Frozen before\nit happened."}
        sentence={'Forecasts are hashed before outcomes, then scored against a "same as last time" baseline.'}
        note="Mock forecast"
        visual={(c) => <ProofLoop clock={c} hash={hash} frozen={frozen} />} />

      <section id="enter" aria-labelledby="enter-title" className="relative z-[1] bg-paper">
        <h2 id="enter-title" className="sr-only">Enter the product</h2>
        <ul>
          {LINKS.map((l) => (
            <li key={l.href} className="border-t border-ink last:border-b">
              <Link href={l.href} data-ink className="group block transition-colors duration-[240ms] hover:bg-ink hover:text-paper focus-visible:bg-ink focus-visible:text-paper focus-visible:outline-offset-[-4px]">
                <span className="page flex min-h-[88px] items-center justify-between gap-4 py-5 md:py-7">
                  <span className="t-display transition-transform duration-[240ms] ease-[var(--ease-out)] group-hover:translate-x-3">{l.title} <span aria-hidden="true">↗</span></span>
                  <span className="t-meta text-right text-ink-2 group-hover:text-paper group-focus-visible:text-paper">{l.meta}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
        <footer className="page flex flex-wrap justify-between gap-2 py-8">
          <p className="t-meta text-ink-2">Drawdown · Viran PromptHack 05 · Data: simulated unless stated</p>
          <p className="t-meta text-ink-2">Real: RRF dates · EIB {FACTS.eib.project} · {FACTS.c2320.case} · FR elections · Viran dataset</p>
        </footer>
      </section>
    </>
  );
}
