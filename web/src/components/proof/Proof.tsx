"use client";
import type { ReactNode } from "react";
import { PageHeader } from "@/components/app/AppShell";
import { FACTS } from "@/data/facts";

/** The test split: twelve months of Viran's data, cut in two. The model only ever sees the left part. */
function Split({ b }: { b: Backtest }) {
  const months = ["Dec", "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov"];
  return (
    <div className="w-full">
      <div className="mb-2 grid grid-cols-2 gap-0">
        <span className="t-meta text-ink">The model learns from · {b.train.from} – {b.train.to}</span>
        <span className="t-meta text-right text-ink-2">Hidden from it · {b.test.from} – {b.test.to}</span>
      </div>
      <div className="relative grid h-10 grid-cols-12">
        <span className="col-span-6 bg-ink" />
        <span className="col-span-6 border border-dashed border-ghost" style={{ backgroundImage: WAIT_HATCH }} />
        <span className="absolute -top-3 -bottom-3 left-1/2 w-0.5 -translate-x-1/2 bg-stop" aria-hidden="true" />
      </div>
      <div className="mt-2 grid grid-cols-12">
        {months.map((m) => <span key={m} className="t-meta text-center text-mute">{m}</span>)}
      </div>
      <p className="t-meta mt-3 text-center text-stop">Cut-off · {b.cutoff}</p>
    </div>
  );
}

type Pair = { baseline: number | null; drawdown: number | null };
type Backtest = {
  status: string; cutoff: string; train: { from: string; to: string }; test: { from: string; to: string };
  headline: { min_lead_months: number; drawdown_pct: number | null; baseline_pct: number | null };
  tenders_in_test: number | null; hit_rate: Pair; brier_skill: number | null;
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
    { n: "01", title: "Hide the recent months", body: `The model only sees tenders and signals up to ${b.cutoff}. Everything after is hidden.`, state: "done" as const },
    { n: "02", title: "Forecast them", body: `It forecasts which buyers will tender in ${b.test.from} – ${b.test.to}. So does a simple "same as last year" guess.`, state: done ? ("done" as const) : ("next" as const) },
    { n: "03", title: "Check what happened", body: `Both are checked against the tenders that really appeared in Viran's data.`, state: done ? ("done" as const) : ("todo" as const) },
  ];
  return (
    <>
      <PageHeader
        kicker="Proof · How we will show it works"
        title="Proof"
        right={
          <div className="max-w-[46ch] md:text-right">
            <p className={`t-meta inline-flex h-6 items-center border px-2 ${done ? "border-ink text-ink" : "border-ink-2 text-ink-2"}`}>{done ? "Results in" : "Results: not in yet"}</p>
            <p className="t-body mt-3 text-ink-2">Tested on months the model never saw. No result is shown until it is measured.</p>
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
          <div className="flex flex-col gap-4 lg:col-span-5">
            <h2 id="split-title" className="t-display-sm">Tested on the past</h2>
            <p className="t-lead max-w-[46ch] text-ink-2">We pretend it is {b.cutoff}. The model forecasts the six months after, then we compare with what really happened. It can&apos;t peek: those months are hidden from it.</p>
          </div>
          <div className="lg:col-span-7 lg:border-l lg:border-line lg:pl-12"><Split b={b} /></div>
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
              what={<>Share of the hidden tenders we had flagged at least {b.headline.min_lead_months} months before they appeared.</>}>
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
