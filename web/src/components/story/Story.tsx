"use client";
import { useEffect } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { Chapter, ProgressRail } from "./Chapter";
import { Opening } from "./visuals";
import { Timed, MoneyShare, GrantLag, RecordScale, HitRate, Verdicts, AlertWhy, RealBook, type Verdict, type Knob } from "./visuals2";
import { Visual3D } from "./Visual3D";
import { REAL_ALERTS, REAL_BUYERS, REAL_CASES, REAL_META, REAL_EU_CYCLE } from "@/data/real";
import { REAL_GRANTS } from "@/data/real/grants";
import { MODEL, modelRow, rulesRow, isFound } from "@/data/model";
import { SCORED, STOPS, MARGIN, BID_COST } from "@/lib/real";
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
const x = (v: number) => `×${v.toFixed(2)}`;
const M = (v: number) => (v >= 1e6 ? `${(v / 1e6).toFixed(2)}M` : `${Math.round(v / 1e3)}k`);
const n0 = (v: number) => v.toLocaleString("en");

/* ---- Ch 2: we rebuilt the record (meta.json, grants.json, model.json dataset_labels) */
const DATASET = REAL_META.dataset.notices;
const TED = (REAL_META.sources as { record_notices?: number } | undefined)?.record_notices ?? 0;
const GH = REAL_GRANTS.headline;
const BZP = GH.bzp_notices, GRANTS = GH.projects_scored;
const DATASET_SHARE = MODEL.dataset_labels?.coverage_share ?? 0;
const RATIO = Math.round((TED + BZP + GRANTS) / DATASET);
/** "2017–2026": first year of the TED archive (model.json protocol note) to the last live notice (meta.json). */
const RECORD_YEARS = `${MODEL.protocol.archive.note.match(/TED archive \w+ (\d{4})/)?.[1] ?? ""}–${(REAL_META.sources as { live?: { last: string } }).live?.last.slice(0, 4) ?? ""}`;

/* ---- Ch 3: the blind test (model.json) + real dated cases (cases.json) */
const P = MODEL.protocol.archive;
const MONTHS = P.scored_months ?? P.cutoffs.length;
const PREDICTIONS = (P.pairs_per_month ?? 0) * MONTHS;
const mA = modelRow(MODEL.methods.archive), rA = rulesRow(MODEL.methods.archive), m26 = modelRow(MODEL.methods.ted2026);
const HITS = REAL_CASES.cases.filter((c) => c.outcome === "hit");
/** Three hits from three different countries, each with both links. */
const SHOW_CASES = HITS.filter((c) => c.signal?.url && c.tender?.url).filter((c, i, a) => a.findIndex((d) => d.country === c.country) === i).slice(0, 3);
const count = (o: string) => REAL_CASES.cases.filter((c) => c.outcome === o).length;
const CASE_COUNTS = `${count("hit")} hits · ${count("false_alarm")} false alarms · ${count("missed")} misses shown`;

/* ---- Ch 4: grant -> tender (grants.json; real windows only) */
const WIN = REAL_GRANTS.windows;
const GRANT_BARS = WIN.map((w) => ({ label: `${w.label} the award`, v: w.real, tone: (w.from < 0 ? "ink" : "flow") as "ink" | "flow", text: pct(w.real, w.real < 0.1 ? 1 : 0) }));

/* ---- Ch 5: the money cycle (eu_cycle.json) */
const EFF = REAL_EU_CYCLE.effects;
const QUARTERS = REAL_EU_CYCLE.eu_total.map((q) => ({ q: q.q, share: q.share, partial: q.partial ?? (q.q === REAL_EU_CYCLE.partial_quarter.q ? (true as const) : undefined) }));
const CYCLE_CHIPS = [
  { k: "RAMP · 2025 VS 2024", v: x(EFF.ramp_2025_vs_2024.ratio) },
  { k: "CLIFF · OCT–NOV 2026 VS 2025", v: x(EFF.cliff_octnov_2026_vs_2025.ratio) },
];

/* ---- Ch 6: every source takes the same test (model.json tested_sources + the two found ones) */
const TS = MODEL.tested_sources;
const tsRow = (key: string, metric: (d: string) => string | undefined): Verdict | null => {
  const s = TS.find((r) => r.key === key);
  return s ? { label: s.label.replace(/\s*\(.*\)\s*/, "").replace(/ annual /, " "), metric: metric(s.detail) ?? "", found: isFound(s.verdict) } : null;
};
const VERDICTS: Verdict[] = [
  { label: "Polish government grants", metric: `${pct(GH.within_12m)} → a tender within 12 months`, found: true },
  { label: "EU money cycle", metric: `${x(EFF.ramp_2025_vs_2024.ratio)} ramp · ${x(EFF.cliff_octnov_2026_vs_2025.ratio)} cliff`, found: true },
  tsRow("pl_plans", (d) => { const m = d.match(/AP all pairs ([\d.]+) -> ([\d.]+)/); return m ? `score ${m[1]} → ${m[2]}` : undefined; }),
  tsRow("eib", (d) => { const m = d.match(/ratio ([\d.]+) \(95% CI ([\d.]+)-([\d.]+)\)/); return m ? `calls ×${m[1]} (CI ${m[2]}–${m[3]})` : undefined; }),
  tsRow("cohesion", (d) => (/no step/i.test(d) ? "no step when a project starts" : undefined)),
  tsRow("rrf", (d) => { const m = d.match(/r ≈ (-?[\d.]+)/); return m ? `r ≈ ${m[1].replace("-", "−")}` : undefined; }),
].filter((v): v is Verdict => !!v);

/* ---- Ch 7: one real alert, its 3 reasons and the notices behind them (alerts.json) */
const WHY_ALERT = SCORED.find((a) => (a.reasons?.length ?? 0) >= 3 && a.reasons!.some((r) => /^Planned-purchase notice/.test(r.text)) && a.evidence.filter((e) => e.url).length >= 2)
  ?? SCORED.find((a) => (a.reasons?.length ?? 0) >= 3) ?? SCORED[0];
const WHY_EVIDENCE = (() => {
  const ev = WHY_ALERT.evidence.filter((e) => e.url && !/^Last award/.test(e.what));
  const pin = ev.filter((e) => /^Prior information/.test(e.what)).at(-1);
  const call = ev.filter((e) => /^Call for tenders/.test(e.what)).at(-1);
  return [pin, call, ...ev].filter((e, i, a): e is NonNullable<typeof e> => !!e && a.indexOf(e) === i).slice(0, 2);
})();
const FEATURES = REAL_META.model?.features.length ?? MODEL.features.length;
/** The threshold knob: each tier (model.json tiers), plus the strictest point of the PR curve above them. */
const KNOB: Knob[] = (() => {
  const tiers = MODEL.tiers.filter((t) => t.precision != null && t.recall != null)
    .map((t) => ({ threshold: t.threshold, precision: t.precision!, recall: t.recall!, fp: MODEL.pr_curve.find((p) => p.threshold === t.threshold)?.fp ?? null, tier: t.key }));
  const top = Math.max(...tiers.map((t) => t.threshold));
  const strict = [...MODEL.pr_curve].filter((p) => p.threshold > top && p.precision != null && p.recall != null).sort((a, b) => b.threshold - a.threshold)[0];
  return [...tiers, ...(strict ? [{ threshold: strict.threshold, precision: strict.precision!, recall: strict.recall!, fp: strict.fp }] : [])].sort((a, b) => a.threshold - b.threshold);
})();

/* ---- Ch 8: the real bid book (lib/real.ts expected €) */
const BOOK = [...SCORED].filter((a) => a.ev !== null && a.ev > 0).sort((a, b) => (b.ev ?? 0) - (a.ev ?? 0)).slice(0, 6);

const LINKS = [
  { href: `/ledger/${FEATURED_BUYER}`, title: "A buyer", meta: "Real notices, a live alert and a past check" },
  { href: "/cliff", title: "Watch the money", meta: "EU money cycle by country, and grant → tender" },
  { href: "/proof", title: "Proof", meta: "How well it predicts, and the ideas that failed" },
];
const CHAPTERS = ["The problem", "The record", "The blind test", "Grant → tender", "Money cycle", "Every source tested", "Every alert shows why", "The bid book"];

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
        note="Illustration"
        visual={(c) => (
          <Visual3D scene="opening" {...c} label="A fund of public money drains into tenders months before the notice is published; suppliers usually arrive on publication day."
            pins={[{ text: "Buyer starts planning · months before", tone: "flow", side: "down" }, { text: "Published · 35 days to answer", side: "up" }]}
            fallback={<Timed clock={c} dur={8} render={(p) => <Opening p={p} />} />} />
        )} />
      <Chapter id="ch-2" index={2} kicker="Proof · the record" title={"We rebuilt\nthe record."}
        sentence={`The dataset holds ${n0(DATASET)} notices, about ${pct(DATASET_SHARE, 1)} of its buyers' calls. We added ${M(TED)} TED notices (${RECORD_YEARS}) for the same buyers, ${M(BZP)} Polish national notices and ${M(GRANTS)} Polish grants: ${RATIO}× the data.`}
        status={{ tone: "measured", text: "Measured · notice counts" }}
        note="Real data"
        visual={(c) => (
          <RecordScale clock={c} dataset={DATASET} share={DATASET_SHARE} parts={[
            { label: `TED notices ${RECORD_YEARS}`, n: TED, fill: "#0E8A57" },
            { label: "Polish national notices (BZP)", n: BZP, fill: "#1DBF73" },
            { label: "Polish government grants", n: GRANTS, fill: "#1DBF73", opacity: 0.45 },
          ]} />
        )} />
      <Chapter id="ch-3" index={3} kicker="Proof · the blind test" title={`Tested on ${MONTHS}\nmonths it\nnever saw.`}
        sentence={`${M(PREDICTIONS)} buyer × category × month predictions, scored against what was published. Of our top 100 each month, ${pct(mA?.p_at_100)} came true${m26 ? ` (${pct(m26.p_at_100)} in 2026)` : ""}. The usual rules (planned-purchase notice, contract runs out, regular cadence): ${pct(rA?.p_at_100)}.`}
        status={{ tone: "measured", text: "Walk-forward · no peeking" }}
        link={{ href: "/proof", label: "The full test ↗" }}
        note="Real results · TED"
        visual={(c) => <HitRate clock={c} ours={mA?.p_at_100 ?? 0} ours26={m26?.p_at_100 ?? null} rules={rA?.p_at_100 ?? 0} months={MONTHS} cases={SHOW_CASES} counts={CASE_COUNTS} />} />
      <Chapter id="ch-4" index={4} kicker="Creativity · a new signal" title={"The grant names\nthe project."}
        sentence={`${n0(GRANTS)} Polish government grants matched to tenders on the national portal: ${pct(GH.within_12m)} got a matching tender within 12 months, typically ${GH.median_lag_months} months after the award (${pct(GH.before_12m, 1)} in the 12 months before).`}
        status={{ tone: "measured", text: "Tested · found (Poland)" }}
        link={{ href: "/cliff#grant-tender", label: "Grant → tender, in detail ↗" }}
        note="Real data · BZP"
        visual={(c) => (
          <GrantLag clock={c} bars={GRANT_BARS}
            foot={[`MEDIAN LAG ${GH.median_lag_months} MONTHS AFTER THE AWARD`, `${n0(GRANTS)} GRANTS · ${n0(BZP)} NATIONAL NOTICES · ${REAL_GRANTS.period.grants}`]} />
        )} />
      <Chapter id="ch-5" index={5} kicker="Creativity · market size" title={"Money sets\nthe size of\nthe market."}
        sentence={`EU-funded calls follow the EU budget: up ${x(EFF.ramp_2025_vs_2024.ratio)} in the 2025 ramp, down ${x(EFF.cliff_octnov_2026_vs_2025.ratio)} in Oct–Nov 2026 as the recovery fund ends. We tell suppliers which markets grow and shrink before the calls appear.`}
        status={{ tone: "measured", text: "Tested · found (market level)" }}
        link={{ href: "/cliff", label: "The cycle by country ↗" }}
        note="Real data · TED"
        visual={(c) => <MoneyShare clock={c} quarters={QUARTERS} chips={CYCLE_CHIPS} />} />
      <Chapter id="ch-6" index={6} kicker="Creativity · repeatable" title={"Every source\ntakes the\nsame test."}
        sentence="A new source goes into the same backtest and gets a verdict. Found: grants, the money cycle. No lift, kept out of the score: procurement plans, EIB loans, EU cohesion projects, recovery-fund payments."
        link={{ href: "/proof", label: "Every test ↗" }}
        note="Real verdicts"
        visual={(c) => <Verdicts clock={c} rows={VERDICTS} />} />
      <Chapter id="ch-7" index={7} kicker="Interpretability" title={"Every alert\nshows why."}
        sentence={`One linear formula over ${FEATURES} named features. Each alert lists its top 3 reasons with their weight and links to the notices behind them.`}
        link={{ href: `/app?alert=${WHY_ALERT.id}`, label: "Open this alert ↗" }}
        note="Real alert"
        visual={(c) => <AlertWhy clock={c} a={WHY_ALERT} features={FEATURES} evidence={WHY_EVIDENCE} knob={KNOB} />} />
      <Chapter id="ch-8" index={8} kicker="Bonus · how a supplier wins" title={"Ranked by the\n€ you can win."}
        sentence={`Expected € = chance of the call × chance to win (from the last bid count) × the buyer's last value × your margin − the cost of a bid. ${REAL_ALERTS.alerts.length} alerts and ${REAL_ALERTS.stops.length} places not to bid, on real buyers.`}
        link={{ href: "/app", label: "Open the bid book ↗" }}
        note="Real alerts · top by expected €"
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
          <p className="t-meta text-ink-2">Drawdown · Viran PromptHack 05 · Chapters 2–8: real measurements · Chapter 1: illustration</p>
          <p className="t-meta text-ink-2">Sources: Viran&apos;s dataset · TED {RECORD_YEARS} · Polish grants (Polski Ład) and the BZP portal · tested and left out: Polish procurement plans, EIB loans, Kohesio, RRF payments</p>
        </footer>
      </section>
    </>
  );
}
