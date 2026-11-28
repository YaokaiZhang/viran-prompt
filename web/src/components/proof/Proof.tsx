"use client";
import type { ReactNode } from "react";
import { PageHeader } from "@/components/app/AppShell";
import { FACTS } from "@/data/facts";

const MONTHS = ["Dec", "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov"];

/** The rolling test as a staircase: one row per cut-off. Black = seen, hatched = hidden, green = the month scored. */
function Staircase({ b }: { b: Backtest }) {
  const first = MONTHS.indexOf(b.monthly[0].cutoff.split(" ")[1]);
  const lead = b.rolling.lead_months;
  return (
    <div className="w-full">
      <div className="mb-2 grid grid-cols-[96px_1fr] gap-3">
        <span className="t-meta text-mute">Cut-off</span>
        <div className="grid grid-cols-12">{MONTHS.map((m) => <span key={m} className="t-meta text-center text-mute">{m}</span>)}</div>
      </div>
      <ol className="flex flex-col gap-1.5">
        {b.monthly.map((m, i) => {
          const cut = first + i;
          return (
            <li key={m.month} className="grid grid-cols-[96px_1fr] items-center gap-3">
              <span className="t-meta text-stop">{m.cutoff}</span>
              <div className="grid h-6 grid-cols-12 gap-px">
                {MONTHS.map((mm, j) => (
                  <span key={mm} className={j < cut ? "bg-ink" : j === cut + lead ? "border-2 border-flow-bright" : "border border-dashed border-ghost"}
                    style={j >= cut && j !== cut + lead ? { backgroundImage: WAIT_HATCH } : undefined} />
                ))}
              </div>
            </li>
          );
        })}
      </ol>
      <div className="t-meta mt-4 flex flex-wrap gap-x-6 gap-y-2 text-ink-2">
        <span className="inline-flex items-center gap-2"><span className="inline-block size-3 bg-ink" />Seen by Drawdown</span>
        <span className="inline-flex items-center gap-2"><span className="inline-block size-3 border border-dashed border-ghost" style={{ backgroundImage: WAIT_HATCH }} />Hidden from it</span>
        <span className="inline-flex items-center gap-2"><span className="inline-block size-3 border-2 border-flow-bright" />Month scored, {lead} months after the cut-off</span>
      </div>
    </div>
  );
}

/** One column per scored month, both Drawdown and the naive guess. Empty until measured. */
function Monthly({ b }: { b: Backtest }) {
  return (
    <div className="grid grid-cols-6 gap-3">
      {b.monthly.map((m) => (
        <div key={m.month} className="flex flex-col gap-2">
          <div className="flex h-40 items-end gap-1.5">
            {[{ v: m.drawdown_pct, strong: true }, { v: m.baseline_pct, strong: false }].map((x, j) => (
              <span key={j} className="relative block h-full flex-1">
                {x.v === null
                  ? <span className="absolute inset-0 border border-dashed border-ghost" style={{ backgroundImage: WAIT_HATCH }} />
                  : <span className={`absolute inset-x-0 bottom-0 ${x.strong ? "bg-ink" : "bg-ghost"}`} style={{ height: `${x.v}%` }} />}
              </span>
            ))}
          </div>
          <span className="t-meta text-ink">{m.month}</span>
          <span className={`t-meta ${m.drawdown_pct === null ? "text-mute" : "mono"}`}>{m.drawdown_pct === null ? "Awaiting" : `${m.drawdown_pct}% vs ${m.baseline_pct}%`}</span>
        </div>
      ))}
    </div>
  );
}

type Pair = { baseline: number | null; drawdown: number | null };
type Backtest = {
  status: string;
  rolling: { data_from: string; first_cutoff: string; last_cutoff: string; lead_months: number };
  monthly: { month: string; cutoff: string; drawdown_pct: number | null; baseline_pct: number | null }[];
  headline: { min_lead_months: number; drawdown_pct: number | null; baseline_pct: number | null };
  tenders_scored: number | null; hit_rate: Pair; brier_skill: number | null;
  precision_at_k: ({ k: number } & Pair)[]; new_pair_lift: Pair;
};

/** Light grey hatch: "not measured yet", deliberately different from the red stop hatch. */
const WAIT_HATCH = "repeating-linear-gradient(135deg, #E4E4E4 0 1px, transparent 1px 7px)";

/** One result bar. Empty (hatched, labelled "awaiting") until the backtest file holds a number. */
function Bar({ label, v, max = 1, fmt, strong }: { label: string; v: number | null; max?: number; fmt: (v: number) => string; strong?: boolean }) {
  return (
    <div className="grid grid-cols-[112px_1fr_72px] items-center gap-3">
      <span className={`t-meta ${strong ? "text-ink" : "text-ink-2"}`}>{label}</span>
      <span className="relative block h-5">
        {v === null
          ? <span className="absolute inset-0 border border-dashed border-ghost" style={{ backgroundImage: WAIT_HATCH }} />
          : <span className={`absolute inset-y-0 left-0 ${strong ? "bg-ink" : "bg-ghost"}`} style={{ width: `${Math.min(100, (v / max) * 100)}%` }} />}
      </span>
      <span className={`text-right ${v === null ? "t-meta text-mute" : "mono"}`}>{v === null ? "Awaiting" : fmt(v)}</span>
    </div>
  );
}

const pct = (v: number) => `${Math.round(v)}%`;
const share = (v: number) => `${Math.round(v * 100)}%`;

function Measure({ n, question, what, tech, children }: { n: string; question: string; what: ReactNode; tech: string; children: ReactNode }) {
  return (
    <article className="flex flex-col gap-4 border-t border-ink pt-5">
      <div className="flex items-baseline justify-between gap-4">
        <span className="t-meta text-ink-2">{n}</span>
        <span className="t-meta text-mute" title="Technical name">{tech}</span>
      </div>
      <h3 className="t-h3">{question}</h3>
      <p className="t-body max-w-[48ch] text-ink-2">{what}</p>
      <div className="mt-1 flex flex-col gap-2.5">{children}</div>
    </article>
  );
}

/** /proof — how Drawdown will be scored. Numbers come from src/data/backtest.json; nulls render as deliberate empty slots. */
export function ProofView({ backtest }: { backtest: Backtest }) {
  const b = backtest;
  const done = b.status !== "pending";
  const steps = [
    { n: "01", title: "Pick a cut-off", body: `Start at ${b.rolling.first_cutoff}. Drawdown only sees tenders and signals up to that day. Everything after is hidden.`, state: "done" as const },
    { n: "02", title: "Forecast, then check", body: `It flags tenders ahead. ${b.rolling.lead_months} months later we check them against what really appeared. So does a simple "same as last year" guess.`, state: done ? ("done" as const) : ("next" as const) },
    { n: "03", title: "Learn, move a month", body: `It re-weights its signals from what it missed, then the cut-off moves forward one month. Repeat until ${b.rolling.last_cutoff}.`, state: done ? ("done" as const) : ("todo" as const) },
  ];
  return (
    <>
      <PageHeader
        kicker="Proof · How we will show it works"
        title="Proof"
        right={
          <div className="max-w-[46ch] md:text-right">
            <p className={`t-meta inline-flex h-6 items-center border px-2 ${done ? "border-ink text-ink" : "border-ink-2 text-ink-2"}`}>{done ? "Results in" : "Results: not in yet"}</p>
            <p className="t-body mt-3 text-ink-2">Replayed a month at a time on data Drawdown had not seen. No result is shown until it is measured.</p>
          </div>
        }
      />
      <section aria-label="Method" className="border-t border-ink">
        <ol className="page grid gap-0 sm:grid-cols-3">
          {steps.map((s, i) => (
            <li key={s.n} className={`flex flex-col gap-2 border-line py-6 ${i < 2 ? "border-b sm:border-r sm:border-b-0 sm:pr-6" : ""} ${i > 0 ? "sm:pl-6" : ""}`}>
              <span className="t-meta flex items-center gap-2 text-ink-2">
                <span className={`inline-flex size-5 items-center justify-center border ${s.state === "done" ? "border-ink bg-ink text-paper" : s.state === "next" ? "border-ink text-ink" : "border-dashed border-mute text-mute"}`} aria-hidden="true">
                  {s.state === "done" ? "✓" : s.n.slice(1)}
                </span>
                {s.state === "done" ? "Done" : s.state === "next" ? "Next" : "Then"}
              </span>
              <span className="t-h3">{s.title}</span>
              <span className="t-body text-ink-2">{s.body}</span>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="split-title" className="border-t border-ink">
        <div className="page grid gap-10 py-8 md:py-10 lg:grid-cols-12 lg:items-center lg:gap-6">
          <div className="flex flex-col gap-4 lg:col-span-4">
            <h2 id="split-title" className="t-display-sm">Replayed month by month</h2>
            <p className="t-lead max-w-[42ch] text-ink-2">We pretend it is {b.rolling.first_cutoff}, then step forward one month at a time. Each step, Drawdown can&apos;t peek past the cut-off, and it learns from what it got wrong.</p>
          </div>
          <div className="lg:col-span-8 lg:border-l lg:border-line lg:pl-12"><Staircase b={b} /></div>
        </div>
      </section>

      <section aria-labelledby="monthly-title" className="border-t border-ink">
        <div className="page grid gap-8 py-8 md:py-10 lg:grid-cols-12 lg:gap-6">
          <div className="flex flex-col gap-3 lg:col-span-4">
            <h2 id="monthly-title" className="t-h3">Does it get better each month?</h2>
            <p className="t-body max-w-[40ch] text-ink-2">Each month&apos;s tenders that Drawdown flagged at least {b.rolling.lead_months} months ahead. If learning from misses works, the black bars climb and pull away from the grey.</p>
            <p className="t-meta flex flex-wrap gap-x-4 gap-y-1 text-ink-2">
              <span className="inline-flex items-center gap-2"><span className="inline-block size-3 bg-ink" />Drawdown</span>
              <span className="inline-flex items-center gap-2"><span className="inline-block size-3 bg-ghost" />Naive guess · same as last year</span>
            </p>
          </div>
          <div className="lg:col-span-8 lg:pl-12"><Monthly b={b} /></div>
        </div>
      </section>

      <section aria-labelledby="measure-title" className="border-t border-ink">
        <div className="page py-8 md:py-10">
          <div className="mb-8 flex flex-col justify-between gap-2 md:flex-row md:items-end">
            <h2 id="measure-title" className="t-display-sm">What we will measure</h2>
            <p className="t-meta flex items-center gap-2 text-ink-2">
              <span className="inline-block h-3 w-6 border border-dashed border-ghost" style={{ backgroundImage: WAIT_HATCH }} />
              Empty until the test runs · results drop in here, unedited
            </p>
          </div>
          <div className="grid gap-x-12 gap-y-12 lg:grid-cols-2">
            <Measure n="01 · Headline" question="Did we see it coming?" tech={`Hit rate, ≥${b.headline.min_lead_months}-month lead`}
              what={<>Across all six months: share of tenders we had flagged at least {b.headline.min_lead_months} months before they appeared.</>}>
              <Bar label="Drawdown" v={b.headline.drawdown_pct} max={100} fmt={pct} strong />
              <Bar label="Naive guess" v={b.headline.baseline_pct} max={100} fmt={pct} />
            </Measure>
            <Measure n="02" question="Are our odds honest?" tech="Brier skill score"
              what={<>When we say 70%, does it happen about 7 times in 10? Scored against the naive guess: above zero means better.</>}>
              <Bar label="Drawdown" v={b.brier_skill} max={1} fmt={(v) => (v > 0 ? "+" : "") + v.toFixed(2)} strong />
              <Bar label="Naive guess" v={b.brier_skill === null ? null : 0} max={1} fmt={() => "0.00"} />
            </Measure>
            <Measure n="03" question="Is the top of the list right?" tech="Precision@k"
              what={<>Of our top 5, 10, 20 and 50 alerts, how many became real tenders.</>}>
              {b.precision_at_k.map((r) => <Bar key={r.k} label={`Top ${r.k}`} v={r.drawdown} fmt={share} strong />)}
            </Measure>
            <Measure n="04" question="Can we spot first-ever purchases?" tech="Lift on new buyer × category pairs"
              what={<>Buyers buying a category for the very first time. A &quot;same as last year&quot; guess cannot see these.</>}>
              <Bar label="Drawdown" v={b.new_pair_lift.drawdown} max={3} fmt={(v) => `${v.toFixed(1)}×`} strong />
              <Bar label="Naive guess" v={b.new_pair_lift.baseline} max={3} fmt={(v) => `${v.toFixed(1)}×`} />
            </Measure>
          </div>
        </div>
      </section>
      <section aria-label="Dataset" className="border-t border-ink">
        <p className="page t-meta py-8 text-ink">
          Scored on Viran&apos;s dataset: {FACTS.viran.tenders.toLocaleString("en-US")} tenders · {FACTS.viran.countries} countries · {FACTS.viran.withDocuments.toLocaleString("en-US")} with documents · Dec 2025 – Nov 2026
        </p>
      </section>
    </>
  );
}
