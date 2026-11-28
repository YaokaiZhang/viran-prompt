"use client";
import { useEffect, useState, type ReactNode } from "react";
import { PageHeader } from "@/components/app/AppShell";
import { FACTS } from "@/data/facts";
import { STOPS } from "@/data/sim";
import { useReducedMotion } from "@/lib/hooks";

/** The seal (360x360): the full fingerprint (SHA-256) of the locked forecast file set on a ring. */
function Seal({ hash, frozen }: { hash: string; frozen: string }) {
  const reduced = useReducedMotion();
  const [drawn, setDrawn] = useState(false);
  useEffect(() => { const id = requestAnimationFrame(() => requestAnimationFrame(() => setDrawn(true))); return () => cancelAnimationFrame(id); }, []);
  const R = 146, C = 2 * Math.PI * R;
  const on = drawn || reduced;
  return (
    <svg viewBox="0 0 360 360" className="w-full max-w-[280px] md:max-w-[320px]" role="img" aria-label={`Seal: fingerprint ${hash} of the forecast file locked ${frozen}`}>
      <defs>
        <path id="seal-ring" d={`M180 ${180 - R} a${R} ${R} 0 1 1 -0.01 0`} />
        <mask id="seal-mask">
          <circle cx="180" cy="180" r={R - 8} fill="none" stroke="#fff" strokeWidth="52" strokeDasharray={C} strokeDashoffset={on ? 0 : C}
            transform="rotate(-90 180 180)" style={{ transition: reduced ? "none" : "stroke-dashoffset 1200ms cubic-bezier(0.65,0,0.35,1)" }} />
        </mask>
      </defs>
      <g className={reduced ? "" : "seal-spin"}>
        <g mask="url(#seal-mask)">
          <text fontFamily="var(--font-mono)" fontSize="13" fill="#0A0A0A">
            <textPath href="#seal-ring" textLength={C * 0.985} lengthAdjust="spacing">{hash}</textPath>
          </text>
          {Array.from({ length: 64 }, (_, i) => {
            const a = (i / 64) * Math.PI * 2 - Math.PI / 2;
            const r1 = 118, r2 = i % 8 === 0 ? 108 : 112;
            const f = (v: number) => Math.round(v * 100) / 100;
            return <line key={i} x1={f(180 + r1 * Math.cos(a))} y1={f(180 + r1 * Math.sin(a))} x2={f(180 + r2 * Math.cos(a))} y2={f(180 + r2 * Math.sin(a))} stroke="#0A0A0A" strokeWidth={1} />;
          })}
        </g>
      </g>
      <circle cx="180" cy="180" r="98" fill="none" stroke="#E4E4E4" />
      <path d="M168 150 h24 v18 h-24 z M173 150 v-7 a7 7 0 0 1 14 0 v7" fill="none" stroke="#0A0A0A" strokeWidth={1.6} />
      <text x="180" y="200" textAnchor="middle" fontFamily="var(--font-display)" fontWeight="500" fontSize="30" letterSpacing="-0.5" fill="#0A0A0A">LOCKED</text>
      <text x="180" y="222" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="12" fill="#3A3A3A">{frozen}</text>
    </svg>
  );
}

function CopyFingerprint({ hash }: { hash: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(hash); }
    catch {
      const t = document.createElement("textarea"); t.value = hash; document.body.appendChild(t); t.select();
      try { document.execCommand("copy"); } catch {} t.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1200);
  };
  return (
    <div className="flex flex-wrap items-center gap-4">
      <code className="mono text-[15px]" title={hash}>{hash.slice(0, 6)}…{hash.slice(-6)}</code>
      <button type="button" onClick={copy} className="tap t-label h-8 min-w-[140px] border border-ink px-3 hover:bg-wash" aria-live="polite">{copied ? "Copied" : "Copy fingerprint"}</button>
      <a href="/proof/forecast.json" className="t-meta text-ink-2 underline underline-offset-4 hover:text-ink">Download the locked file ↗</a>
    </div>
  );
}

type Pair = { baseline: number | null; drawdown: number | null };
type Backtest = {
  status: string; frozen_at: string; forecasts_frozen: number; window_closes: string | null;
  headline: { min_lead_months: number; drawdown_pct: number | null; baseline_pct: number | null };
  tenders_published_in_window: number | null; hit_rate: Pair; brier_skill: number | null;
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
export function ProofView({ hash, frozen, count, backtest }: { hash: string; frozen: string; count: number; backtest: Backtest }) {
  const b = backtest;
  const done = b.status !== "pending";
  const stops = STOPS.length;
  const steps = [
    { n: "01", title: "Lock the forecasts", body: `${count} forecasts locked on ${b.frozen_at}: ${count - stops} "bid", ${stops} "don't bid".`, state: "done" as const },
    { n: "02", title: "Replay the past", body: `Run the same method on Viran's ${FACTS.viran.tenders.toLocaleString("en-US")} past tenders, outcomes hidden.`, state: done ? ("done" as const) : ("next" as const) },
    { n: "03", title: "Count the hits", body: `Compare with a naive guess: "same as last year".`, state: done ? ("done" as const) : ("todo" as const) },
  ];
  return (
    <>
      <PageHeader
        kicker="Proof · How we will show it works"
        title="Proof"
        right={
          <div className="max-w-[46ch] md:text-right">
            <p className={`t-meta inline-flex h-6 items-center border px-2 ${done ? "border-ink text-ink" : "border-ink-2 text-ink-2"}`}>{done ? "Results in" : "Results: not in yet"}</p>
            <p className="t-body mt-3 text-ink-2">Forecasts are locked first, then scored. No result is shown until it is measured.</p>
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

      <section aria-labelledby="seal-title" className="border-t border-ink">
        <div className="page grid gap-10 py-8 md:py-10 lg:grid-cols-12 lg:items-center lg:gap-6">
          <div className="flex justify-center lg:col-span-4 lg:justify-start"><Seal hash={hash} frozen={frozen} /></div>
          <div className="flex flex-col gap-4 lg:col-span-8 lg:border-l lg:border-line lg:pl-12">
            <h2 id="seal-title" className="t-display-sm">Locked in advance</h2>
            <p className="t-lead max-w-[52ch] text-ink-2">This ring is the file&apos;s digital fingerprint. Change one character of a forecast and it no longer matches, so nobody can edit a forecast after the tenders appear.</p>
            <CopyFingerprint hash={hash} />
            <p className="t-meta text-mute">Fingerprint type: SHA-256 · computed when the site is built · mock file for this demo</p>
          </div>
        </div>
      </section>

      <section aria-labelledby="measure-title" className="border-t border-ink">
        <div className="page py-8 md:py-10">
          <div className="mb-8 flex flex-col justify-between gap-2 md:flex-row md:items-end">
            <h2 id="measure-title" className="t-display-sm">What we will measure</h2>
            <p className="t-meta flex items-center gap-2 text-ink-2">
              <span className="inline-block h-3 w-6 border border-dashed border-ghost" style={{ backgroundImage: WAIT_HATCH }} />
              Empty until the replay runs · results drop in here, unedited
            </p>
          </div>
          <div className="grid gap-x-12 gap-y-12 lg:grid-cols-2">
            <Measure n="01 · Headline" question="Did we see it coming?" tech={`Hit rate, ≥${b.headline.min_lead_months}-month lead`}
              what={<>Share of published tenders we had flagged at least {b.headline.min_lead_months} months before they appeared.</>}>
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
