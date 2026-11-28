"use client";
import { useEffect } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { Chapter, ProgressRail } from "./Chapter";
import { Opening, CliffBars, LoanToTenders, CapGauge, CopyCascade, BookSort } from "./visuals";
import { ElectionClock, ModelScore, Timed } from "./visuals2";
import { Visual3D } from "./Visual3D";
import { FACTS } from "@/data/facts";
import { REAL_ALERTS, REAL_BUYERS, REAL_CASES, REAL_RRF } from "@/data/real";
import { isFound, MODEL, MODEL_IS_FIXTURE, modelRow, rulesRow } from "@/data/model";
import { SCORED } from "@/lib/real";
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

/** What the tests in model.json say about each money idea (matched loosely on the pipeline's keys). */
const tested = (re: RegExp) => MODEL.tested_sources.find((t) => re.test(t.key) || re.test(t.label));
const statusOf = (re: RegExp) => {
  const t = tested(re);
  if (!t) return { tone: "idea" as const, text: "Idea · not yet tested" };
  return isFound(t.verdict) ? { tone: "measured" as const, text: "Tested · found" } : { tone: "notfound" as const, text: "Tested · doesn't predict call timing" };
};
const RRF_TEST = /rrf|recovery/i, LOAN_TEST = /eib|loan/i;
const pct = (v: number | null | undefined) => (v == null ? "—" : `${Math.round(v * 100)}%`);
const of20 = (v: number | null | undefined) => (v == null ? "—" : `${Math.round(v * 20)} of 20`);
const unpaidBn = Math.round(REAL_RRF.eu.unpaid_eur / 1e9);

/** Ch-8 sentence, from the measured model. */
const PROOF_SENTENCE = (() => {
  const mA = modelRow(MODEL.methods.archive), rA = rulesRow(MODEL.methods.archive), m26 = modelRow(MODEL.methods.ted2026);
  const likely = MODEL.tiers.find((t) => t.key === "likely");
  const parts = [
    "Each month it ranks every buyer + category pair by its chance of publishing a call.",
    mA?.p_at_20 != null ? `Tested on years it had not seen, ${of20(mA.p_at_20)} of its top pairs published that month${rA?.p_at_20 != null ? ` (our old rules: ${of20(rA.p_at_20)})` : ""}${m26?.p_at_20 != null ? `; in 2026, ${of20(m26.p_at_20)}` : ""}.` : "",
    likely?.precision != null ? `Its "likely" alerts come true ${pct(likely.precision)} of the time, but catch only ${pct(likely.recall)} of calls.` : "",
  ];
  return parts.filter(Boolean).join(" ");
})();
const COLD = MODEL.cold_start?.p_at_500 != null ? `Related test: first-time purchases are hard to call · ${(MODEL.cold_start.p_at_500 * 100).toFixed(1)}% of the top 500 came true` : undefined;

const LINKS = [
  { href: `/ledger/${FEATURED_BUYER}`, title: "A buyer", meta: "Real notices, a live alert and a past check" },
  { href: "/cliff", title: "EU deadline", meta: "Real payment gaps by country, before 31 Dec 2026" },
  { href: "/proof", title: "Proof", meta: "How well it predicts, and the ideas that failed" },
];
const CHAPTERS = ["The problem", "EU deadline", "Bank loans", "Spending limits", "New councils", "Neighbours", "The bid book", "Measured"];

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
        sentence="They find a tender the day it is published, with 35 days to answer. The buyer decided to buy months earlier."
        note="Simulated fund"
        visual={(c) => (
          <Visual3D scene="opening" {...c} label="A fund of public money drains into tenders months before the notice is published; suppliers usually arrive on publication day."
            pins={[{ text: "Buyer starts planning · months before", tone: "flow", side: "down" }, { text: "Published · 35 days to answer", side: "up" }]}
            fallback={<Timed clock={c} dur={8} render={(p) => <Opening p={p} />} />} />
        )} />
      <Chapter id="ch-2" index={2} three kicker="Idea 1 · EU deadline" title={"A hard\ndeadline."}
        sentence={`The EU's post-COVID recovery fund must be paid out by ${FACTS.rrf.paymentsDue}; €${unpaidBn}bn is still unpaid. We expected a rush to tender. In the EU journal's calls so far, there is none, and payment gaps don't predict when a buyer's next call comes.`}
        status={statusOf(RRF_TEST)}
        link={{ href: "/cliff", label: "Real payment gaps by country ↗" }}
        note="Illustration · what a rush would look like, not seen in the data"
        visual={(c) => (
          <Visual3D scene="cliff" {...c} label="Illustration, not data: what a deadline rush would look like, with coin stacks growing toward August 2026 and dropping after 31 December. The real calls show no such rush so far."
            pins={[{ text: `${FACTS.rrf.targetsDue} · targets due`, side: "down" }, { text: `${FACTS.rrf.paymentsDue} · payments due`, tone: "stop", side: "right" }]}
            fallback={<Timed clock={c} dur={7} render={(p) => <CliffBars p={p} />} />} />
        )} />
      <Chapter id="ch-3" index={3} three kicker="Idea 2 · Follow the loans" title={"Loan signed.\nThen what?"}
        sentence="The European Investment Bank, the EU's bank, publishes every loan it signs. We expected the borrower's tenders to follow within two years. Tested on the archive, a signed loan does not predict the timing of a known buyer's next call."
        status={statusOf(LOAN_TEST)}
        tag={tested(LOAN_TEST)?.detail}
        link={{ href: "/ledger/tallinn", label: "Real loan: Tallinn ↗" }}
        note="Real loan · expected timing, not seen in the data"
        visual={(c) => (
          <Visual3D scene="loan" {...c} label="A real European Investment Bank loan pours into Tallinn's fund. The tenders 6 to 24 months later are what we expected; across many borrowers the data does not show them."
            pins={[{ text: <>Real: Tallinn · {FACTS.eib.amountLabel} bank loan · signed {FACTS.eib.signed}</>, side: "right", phoneSide: "up" }, { text: "Expected: tenders 6–24 months later · not seen in call timing", tone: "mute", side: "down" }]}
            fallback={<Timed clock={c} dur={8} render={(p) => <LoanToTenders p={p} />} />} />
        )} />
      <Chapter id="ch-4" index={4} three kicker="Idea 3 · Contracts end early" title={"Money runs\nout first."}
        sentence="Every multi-year contract must state a spending limit. Once it is used up, the buyer has to re-tender, possibly months before the end date. We have not tested how often that happens."
        status={{ tone: "idea", text: "Idea · not yet tested" }}
        tag={`EU court ruling ${FACTS.c2320.case} · ${FACTS.c2320.judgment}`}
        note="Simulated contract · idea"
        visual={(c) => (
          <Visual3D scene="cap" {...c} label="A contract's money runs out at month 15 of a 24-month calendar: the re-tender comes 9 months early."
            pins={[{ text: "⊘ Limit used up", tone: "stop", side: "left" }, { text: "Contract end date", side: "up" }, { text: "Re-tender · 9 months early", tone: "flow", side: "up" }]}
            fallback={<Timed clock={c} dur={8} render={(p) => <CapGauge p={p} />} />} />
        )} />
      <Chapter id="ch-5" index={5} kicker="Idea 4 · Election clock" title={"New council,\nnew tenders?"}
        sentence={`After France's municipal elections (${FACTS.frenchElections.rounds}), we expect new councils to buy studies first, then their investment plan. Not tested yet.`}
        status={{ tone: "idea", text: "Idea · not yet tested" }}
        note="Illustration · expected order"
        visual={(c) => <ElectionClock clock={c} />} />
      <Chapter id="ch-6" index={6} three kicker="Idea 5 · Buyers copy buyers" title={"Neighbours\nbuy next?"}
        sentence="When one town buys something new, we expect its neighbours to buy the same within 6-18 months. Not tested yet."
        status={{ tone: "idea", text: "Idea · not yet tested" }}
        tag={COLD}
        note="Simulated towns · idea"
        visual={(c) => (
          <Visual3D scene="cascade" {...c} label="A purchase spreads from a first town to its neighbours, wave by wave, each town publishing a similar tender."
            pins={[{ text: "First buyer", side: "down" }, { text: "+6 months", tone: "flow", side: "up" }, { text: "+18 months", tone: "flow", side: "up" }]}
            fallback={<Timed clock={c} dur={7} render={(p) => <CopyCascade p={p} />} />} />
        )} />
      <Chapter id="ch-7" index={7} kicker="The bid book" title={"Ranked by\nwhat you win."}
        sentence="Every alert gets the € you can expect to win, after the odds and the cost of bidding. Some say: don't bid here."
        note="Simulated alerts"
        visual={(c) => <Timed clock={c} dur={6.5} hold={3.5} render={(p) => <BookSort p={p} />} />} />
      <Chapter id="ch-8" index={8} kicker="Proof" title={"Measured\non years it\nhad not seen."}
        sentence={PROOF_SENTENCE}
        status={{ tone: "measured", text: "Tested · EU journal archive + 2026" }}
        link={{ href: "/proof", label: "The full test ↗" }}
        note={MODEL_IS_FIXTURE ? "Preliminary numbers from the model review" : "Real results"}
        visual={(c) => <ModelScore clock={c} />} />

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
          <p className="t-meta text-ink-2">Drawdown · Viran PromptHack 05 · Bid book, buyers and proof: real public notices · Story visuals: illustrations</p>
          <p className="t-meta text-ink-2">Real facts used: EU recovery fund deadlines and payments · Tallinn&apos;s €100M bank loan · 2021 EU court ruling on contract limits · French municipal elections · Viran&apos;s dataset · EU journal archive</p>
        </footer>
      </section>
    </>
  );
}
