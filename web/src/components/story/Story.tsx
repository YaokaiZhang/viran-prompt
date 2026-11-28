"use client";
import Link from "next/link";
import { Chapter, ProgressRail } from "./Chapter";
import { LateTimeline, ClockToPot, CliffBars, LoanToTenders, CapGauge, ElectionOrder, CopyCascade, BookSort, SealAndScore } from "./visuals";
import { FACTS } from "@/data/facts";

const LINKS = [
  { href: "/app", title: "Bid book", meta: "Ranked alerts" },
  { href: "/ledger/tallinn", title: "Ledger", meta: "Pots of one buyer" },
  { href: "/cliff", title: "Cliff", meta: "EU money deadline" },
  { href: "/proof", title: "Proof", meta: "Scorecard" },
];

/** The scroll story (4.1): ten sections, one idea each. */
export function Story({ hash, frozen }: { hash: string; frozen: string }) {
  return (
    <>
      <ProgressRail count={10} />
      <Chapter id="ch-1" index={1} gate kicker="The problem" title={"Too late,\nevery time."}
        sentence="Most suppliers meet a tender the day it is published, with a spec someone else wrote."
        visual={(p) => <LateTimeline p={p} />} />
      <Chapter id="ch-2" index={2} kicker="The shift" title={"Model money,\nnot time."}
        sentence="Every tender is money leaving a pot: watch the pot, see the tender coming."
        steps={["Pot committed", "Deadline fixed", "Balance burns", "Tender drops"]}
        visual={(p) => <ClockToPot p={p} />} />
      <Chapter id="ch-3" index={3} kicker="Signal 1 · EU-money cliff" title={"Surge,\nthen cliff."}
        sentence={`EU recovery targets were due ${FACTS.rrf.targetsDue}, payments by ${FACTS.rrf.paymentsDue}: late spenders rush, then stop.`}
        steps={["Targets due 31 Aug", "Payments due 31 Dec", "Late countries rush", "Then: the cliff"]}
        note="Illustrative volumes"
        visual={(p) => <CliffBars p={p} />} />
      <Chapter id="ch-4" index={4} kicker="Signal 2 · Follow the loans" title={"Loan signed.\nTenders follow."}
        sentence="The EIB publishes public projects before it lends; a signed loan means tenders 6-24 months later."
        steps={["Project published", "Loan signed", "Pot opens", "Tenders: 6-24 months"]}
        note="Illustrative timing"
        visual={(p) => <LoanToTenders p={p} />} />
      <Chapter id="ch-5" index={5} kicker="Signal 3 · Contracts end early" title={"The cap runs\nout first."}
        sentence={`Since ${FACTS.c2320.case} every framework states a cap; once spent, the contract is over, whatever the date.`}
        steps={["Cap stated", "Spend tracked", "Gauge hits 100%", "Re-tender, early"]}
        note="Simulated contract"
        visual={(p) => <CapGauge p={p} />} />
      <Chapter id="ch-6" index={6} kicker="Signal 4 · Election clock" title={"New council,\nnew list."}
        sentence={`After the French municipal elections of ${FACTS.frenchElections.rounds}, new councils buy in a set order.`}
        steps={["Vote: 15 & 22 Mar", "Studies & advisers", "Investment plan", "Works tenders"]}
        visual={(p) => <ElectionOrder p={p} />} />
      <Chapter id="ch-7" index={7} kicker="Signal 5 · Buyers copy buyers" title={"Neighbours\nbuy next."}
        sentence="When one town buys something new and it works, neighbours follow within 6-18 months."
        steps={["First buyer", "It works", "Spec travels", "Neighbours tender"]}
        note="Simulated towns"
        visual={(p) => <CopyCascade p={p} />} />
      <Chapter id="ch-8" index={8} kicker="Signal 6 · The bid book" title={"Ranked by what\nit's worth."}
        sentence="Each alert is scored as expected value, and some say: don't bid here."
        note="Simulated alerts"
        visual={(p) => <BookSort p={p} />} />
      <Chapter id="ch-9" index={9} kicker="Proof" title={"Frozen before\nit happened."}
        sentence={'Forecasts are hashed before outcomes, then scored against a "same as last time" baseline.'}
        steps={["Forecast frozen", "Hash published", "Outcomes arrive", "Scored honestly"]}
        note="Mock forecast"
        visual={(p) => <SealAndScore p={p} hash={hash} frozen={frozen} />} />

      <section id="ch-10" data-chapter={10} aria-labelledby="enter-title" className="border-t border-ink pt-10 md:pt-16">
        <div className="page">
          <p className="t-meta text-ink-2"><span className="text-ink">10</span> / Enter</p>
          <h2 id="enter-title" className="sr-only">Enter the product</h2>
        </div>
        <ul className="mt-8 md:mt-12">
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
