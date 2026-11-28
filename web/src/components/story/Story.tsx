"use client";
import { useEffect } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { Chapter, ProgressRail } from "./Chapter";
import { Opening, BookSort } from "./visuals";
import { ModelScore, Timed, CoverageGrid, MoneyShare, GrantLag, ProfileBars, PlansEarly } from "./visuals2";
import { Visual3D } from "./Visual3D";
import { REAL_ALERTS, REAL_BUYERS, REAL_CASES, REAL_META, REAL_EU_CYCLE, REAL_EU_PROFILE } from "@/data/real";
import { MODEL, modelRow, rulesRow } from "@/data/model";
import { COVERAGE } from "@/data/coverage";
import { PITCH } from "@/data/sim";

type PlanArm = { ap: number };
/** Polish plan backtest, written by the pipeline into model.json (not part of the typed core). */
const PL_PLANS = (MODEL as unknown as {
  pl_plans: { fetch: { plans_ours: number }; backtest: { archive: { pl: { base: PlanArm; plans: PlanArm } } } };
}).pl_plans;
const PL_PL = PL_PLANS.backtest.archive.pl;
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

const pct = (v: number | null | undefined, d = 0) => (v == null ? "—" : `${(v * 100).toFixed(d)}%`);
const of20 = (v: number | null | undefined) => (v == null ? "—" : `${Math.round(v * 20)} of 20`);
const x = (v: number) => `×${v.toFixed(2)}`;

/* ---- Ch 2: the provided dataset is a sample (model.json dataset_labels, meta.json sources, coverage.json) */
const SRC = (REAL_META.sources ?? {}) as { archive?: { rows: number }; live?: { rows: number } };
const ARCHIVE_ROWS = SRC.archive?.rows ?? 0, LIVE_ROWS = SRC.live?.rows ?? 0;
const DATASET_SHARE = MODEL.dataset_labels?.coverage_share ?? 0;
const COV_A = COVERAGE.protocols.archive.universes.strict.share_covered ?? 0;
const COV_26 = COVERAGE.protocols.ted2026?.universes.strict.share_covered ?? COV_A;
const COVERED: [number, number] = [Math.min(COV_A, COV_26), Math.max(COV_A, COV_26)];
const CEILING = MODEL.protocol.archive.note.match(/Ceiling: (\d+)%/)?.[1];
const M = (v: number) => (v >= 1e6 ? `${(v / 1e6).toFixed(2)}M` : `${Math.round(v / 1e3)}k`);

/* ---- Ch 3: the model (model.json; the 2026 tiers from coverage.json's full universe, which equals model.json's 2026 universe) */
const mA = modelRow(MODEL.methods.archive), rA = rulesRow(MODEL.methods.archive), m26 = modelRow(MODEL.methods.ted2026);
const T26 = COVERAGE.protocols.ted2026?.universes.full.tiers ?? MODEL.tiers;
const LIKELY = T26.find((t) => t.key === "likely"), WATCH = T26.find((t) => t.key === "watch");
const PROOF_SENTENCE = [
  "Each month a calibrated logistic regression scores every buyer + category pair: will it publish a call?",
  `On archive years it had not seen, it scores ${mA?.ap ?? "—"} average precision; our hand-written rules, ${rA?.ap ?? "—"}.`,
  m26 ? `On 2026, ${of20(m26.p_at_20)} top pairs and ${pct(m26.p_at_100)} of the top 100 published.` : "",
  LIKELY && WATCH ? `“Likely” alerts were right ${pct(LIKELY.precision)} of the time, “watch” ${pct(WATCH.precision)}.` : "",
].filter(Boolean).join(" ");

/* ---- Ch 4: the money cycle (eu_cycle.json) */
const EFF = REAL_EU_CYCLE.effects;
const QUARTERS = REAL_EU_CYCLE.eu_total.map((q) => ({ q: q.q, share: q.share, partial: q.partial ?? (q.q === REAL_EU_CYCLE.partial_quarter.q ? (true as const) : undefined) }));
const PEAK = QUARTERS.filter((q) => q.share != null).reduce((a, b) => ((b.share ?? 0) > (a.share ?? 0) ? b : a));
const CYCLE_CHIPS = [
  { k: "RAMP · 2025 VS 2024", v: x(EFF.ramp_2025_vs_2024.ratio) },
  { k: "CLIFF · OCT–NOV 2026 VS 2025", v: x(EFF.cliff_octnov_2026_vs_2025.ratio) },
  { k: "RRF-HEAVY · Q2–Q3 2026 VS 2025", v: x(EFF.cliff_rrf_heavy.ratio) },
];

/* ---- Ch 6: tender profile (eu_profile.json) */
const PE = REAL_EU_PROFILE.effects;
const PROFILE_ROWS = [
  { label: "Works · single-bid awards", ...PE.works.single_bid },
  { label: "Works · failed or discontinued", ...PE.works.fail },
  { label: "Supplies · single-bid awards", ...PE.supplies.single_bid },
];
const sgn = (v: number) => `${v > 0 ? "+" : "−"}${Math.abs(v)}`;

const LINKS = [
  { href: `/ledger/${FEATURED_BUYER}`, title: "A buyer", meta: "Real notices, a live alert and a past check" },
  { href: "/cliff", title: "Watch the money", meta: "EU money cycle by country, and grant → tender" },
  { href: "/proof", title: "Proof", meta: "How well it predicts, and the ideas that failed" },
];
const CHAPTERS = ["The problem", "A 3% sample", "The model", "Money cycle", "Grant → tender", "Tender profile", "Polish plans", "The bid book"];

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
      <Chapter id="ch-2" index={2} kicker="The data gap" title={"The dataset\nsees 3%."}
        sentence={`The provided dataset holds only ${pct(DATASET_SHARE, 1)} of the 2026 TED calls its own buyers published. So we rebuilt the rest from the public TED record: ${M(ARCHIVE_ROWS)} notices from 2017–2025 and ${M(LIVE_ROWS)} from 2026, for the same buyers.`}
        status={{ tone: "measured", text: "Measured · complete TED record" }}
        tag={CEILING ? `${CEILING}% of each month's calls come from buyer + category pairs we already track` : undefined}
        link={{ href: "/proof", label: "Where we have data ↗" }}
        note="Real data"
        visual={(c) => <CoverageGrid clock={c} datasetShare={DATASET_SHARE} archiveRows={ARCHIVE_ROWS} liveRows={LIVE_ROWS} covered={COVERED} />} />
      <Chapter id="ch-3" index={3} kicker="The model" title={"Which calls\nare coming."}
        sentence={PROOF_SENTENCE}
        status={{ tone: "measured", text: "Tested · archive years + 2026" }}
        link={{ href: "/proof", label: "The full test ↗" }}
        note="Real results"
        visual={(c) => <ModelScore clock={c} />} />
      <Chapter id="ch-4" index={4} kicker="Watch the money · 1 · Market volume" title={"Money comes\nin cycles."}
        sentence={`EU-funded calls follow the EU budget cycle. Their share of all TED calls peaked at ${pct(PEAK.share, 1)} in ${PEAK.q}. The 2021–27 ramp lifted them ${x(EFF.ramp_2025_vs_2024.ratio)} in 2025; as the recovery fund ends they dropped ${x(EFF.cliff_octnov_2026_vs_2025.ratio)} in Oct–Nov 2026 vs 2025, and ${x(EFF.cliff_rrf_heavy.ratio)} in recovery-fund-heavy countries (Q2–Q3).`}
        status={{ tone: "measured", text: "Tested · found (market level)" }}
        tag="Sizes the market by country and sector, before the calls appear"
        link={{ href: "/cliff", label: "The cycle by country ↗" }}
        note="Real data · TED"
        visual={(c) => <MoneyShare clock={c} quarters={QUARTERS} chips={CYCLE_CHIPS} />} />
      <Chapter id="ch-5" index={5} kicker="Watch the money · 2 · Grant → tender" title={"The grant names\nthe project."}
        sentence={`We matched Polish government grants (2021–23) to tenders on the national portal. ${pct(PITCH.grant.within12)} of funded projects got a matching tender within 12 months and ${pct(PITCH.grant.within18)} within 18, against ${pct(PITCH.grant.placebo12, 1)} and ${pct(PITCH.grant.placebo18, 1)} in the placebo check. Median lag: ${PITCH.grant.medianLagMonths} months.`}
        status={{ tone: "measured", text: "Tested · found (Poland)" }}
        tag="Programmes ended in 2023: this shows the mechanism. Tenders are national, below the EU threshold."
        link={{ href: "/cliff#grant-tender", label: "Grant → tender, in detail ↗" }}
        note="Real data · BZP"
        visual={(c) => (
          <GrantLag clock={c}
            bars={[
              { label: "Funded · within 12 months", v: PITCH.grant.within12, tone: "flow", text: pct(PITCH.grant.within12) },
              { label: "Funded · within 18 months", v: PITCH.grant.within18, tone: "flow", text: pct(PITCH.grant.within18) },
              { label: "Funded · 12 months before", v: PITCH.grant.before12, tone: "ink", text: pct(PITCH.grant.before12, 1) },
              { label: "Placebo · within 12 months", v: PITCH.grant.placebo12, tone: "mute", text: pct(PITCH.grant.placebo12, 1), dashed: true },
              { label: "Placebo · within 18 months", v: PITCH.grant.placebo18, tone: "mute", text: pct(PITCH.grant.placebo18, 1), dashed: true },
            ]}
            foot={[`MEDIAN LAG ${PITCH.grant.medianLagMonths} MONTHS · MOST TENDERS IN MONTH ${PITCH.grant.peakMonth}`, "PLACEBO CHECK SHOWN DASHED · METHOD ON /CLIFF"]} />
        )} />
      <Chapter id="ch-6" index={6} kicker="Watch the money · 3 · Tender profile" title={"EU money\nchanges the bid."}
        sentence={`EU-funded tenders behave differently. Works draw more bidders (${sgn(PE.works.single_bid.pp)} pp single-bid awards) but fail more often (${sgn(PE.works.fail.pp)} pp). Supplies get more single-bid awards (${sgn(PE.supplies.single_bid.pp)} pp). That changes how worth bidding a call is.`}
        status={{ tone: "measured", text: "Tested · found" }}
        tag={`TED award notices ${REAL_EU_PROFILE.period} · compared within country, year, category and procedure`}
        note="Real data · TED"
        visual={(c) => <ProfileBars clock={c} rows={PROFILE_ROWS} />} />
      <Chapter id="ch-7" index={7} kicker="Tested · Polish procurement plans" title={"Plans before\nthe call."}
        sentence={`Polish buyers publish yearly procurement plans. We fetched ${PL_PLANS.fetch.plans_ours.toLocaleString("en")} plans of our buyers and tested them. Planned pairs do get more calls, but the buyer's own history already shows it: the score for Polish pairs moves from ${PL_PL.base.ap.toFixed(3)} to ${PL_PL.plans.ap.toFixed(3)}. Plans show on alerts as evidence, not in the score.`}
        status={{ tone: "notfound", text: "Tested · no extra lift" }}
        tag="Polish plans (e-Zamówienia) · walk-forward on archive years · same rows with and without plans"
        note="Real data · Poland"
        visual={(c) => (
          <PlansEarly clock={c} bars={[
            { label: "Polish pairs · model without plans", v: PL_PL.base.ap, tone: "mute", text: PL_PL.base.ap.toFixed(3) },
            { label: "Polish pairs · model with plans", v: PL_PL.plans.ap, tone: "flow", text: PL_PL.plans.ap.toFixed(3) },
          ]} />
        )} />
      <Chapter id="ch-8" index={8} kicker="The bid book" title={"Ranked by\nwhat you win."}
        sentence="Every alert gets the € you can expect to win, after the odds and the cost of bidding. Some say: don't bid here."
        note="Simulated alerts"
        visual={(c) => <Timed clock={c} dur={6.5} hold={3.5} render={(p) => <BookSort p={p} />} />} />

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
          <p className="t-meta text-ink-2">Drawdown · Viran PromptHack 05 · Chapters 2–7: real measurements · Chapters 1 and 8: illustrations</p>
          <p className="t-meta text-ink-2">Sources: Viran&apos;s dataset · TED archive 2017–2025 and TED 2026 · TED award notices 2019–2023 · Polish grants (Polski Ład) and the BZP portal · Polish procurement plans (tested)</p>
        </footer>
      </section>
    </>
  );
}
