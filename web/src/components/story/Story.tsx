"use client";
import Link from "next/link";
import { Chapter, ProgressRail } from "./Chapter";
import { Opening, CliffBars, LoanToTenders, CapGauge, ElectionOrder, CopyCascade, BookSort, SealAndScore } from "./visuals";
import { FACTS } from "@/data/facts";

const LINKS = [
  { href: "/app", title: "Bid book", meta: "Ranked alerts" },
  { href: "/ledger/fr-n-0412", title: "Ledger", meta: "Pots of one buyer" },
  { href: "/cliff", title: "Cliff", meta: "EU money deadline" },
  { href: "/proof", title: "Proof", meta: "Scorecard" },
];

/** The scroll story: an opening, one chapter per signal (6), then proof + the way in. */
export function Story({ hash, frozen }: { hash: string; frozen: string }) {
  return (
    <>
      <ProgressRail count={8} />
      <Chapter id="ch-1" index={1} gate kicker="The problem → the shift" title={"Too late.\nWatch the money."}
        sentence="Suppliers meet a tender the day it is published. The money behind it started moving months earlier."
        steps={["Spec written by others", "35 days to answer", "Watch the pot", "Arrive months early"]}
        visual={(p) => <Opening p={p} />} />
      <Chapter id="ch-2" index={2} kicker="Signal 1 · EU-money cliff" title={"Surge,\nthen cliff."}
        sentence={`EU recovery targets were due ${FACTS.rrf.targetsDue}, payments by ${FACTS.rrf.paymentsDue}: late spenders rush, then stop.`}
        note="Illustrative volumes"
        visual={(p) => <CliffBars p={p} />} />
      <Chapter id="ch-3" index={3} kicker="Signal 2 · Follow the loans" title={"Loan signed.\nTenders follow."}
        sentence="The EIB publishes public projects before it lends; a signed loan means tenders 6-24 months later."
        steps={["Project published", "Loan signed", "Pot opens", "Tenders: 6-24 months"]}
        link={{ href: "/ledger/tallinn", label: "Tallinn case file ↗" }}
        note="Real loan"
        visual={(p) => <LoanToTenders p={p} />} />
      <Chapter id="ch-4" index={4} kicker="Signal 3 · Contracts end early" title={"The cap runs\nout first."}
        sentence={`Since the ${FACTS.c2320.case} ruling every framework states a cap; once spent, the contract is over, whatever the date.`}
        steps={["Cap stated", "Spend tracked", "Gauge hits 100%", "Re-tender, early"]}
        note="Simulated contract"
        visual={(p) => <CapGauge p={p} />} />
      <Chapter id="ch-5" index={5} kicker="Signal 4 · Election clock" title={"New council,\nnew list."}
        sentence={`After the French municipal elections of ${FACTS.frenchElections.rounds}, new councils buy in a set order.`}
        visual={(p) => <ElectionOrder p={p} />} />
      <Chapter id="ch-6" index={6} kicker="Signal 5 · Buyers copy buyers" title={"Neighbours\nbuy next."}
        sentence="When one town buys something new and it works, neighbours follow within 6-18 months. No purchase history needed."
        steps={["First buyer", "It works", "Spec travels", "Neighbours tender"]}
        note="Simulated towns"
        visual={(p) => <CopyCascade p={p} />} />
      <Chapter id="ch-7" index={7} kicker="Signal 6 · The bid book" title={"Ranked by what\nit's worth."}
        sentence="Each alert is scored as expected value, and some say: don't bid here."
        note="Simulated alerts"
        visual={(p) => <BookSort p={p} />} />
      <Chapter id="ch-8" index={8} kicker="Proof" title={"Frozen before\nit happened."}
        sentence={'Forecasts are hashed before outcomes, then scored against a "same as last time" baseline.'}
        steps={["Forecast frozen", "Hash published", "Outcomes arrive", "Scored honestly"]}
        note="Mock forecast"
        visual={(p) => <SealAndScore p={p} hash={hash} frozen={frozen} />} />

      <section id="enter" aria-labelledby="enter-title">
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
