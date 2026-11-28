"use client";
import { useEffect, useState } from "react";
import { PageHeader } from "@/components/app/AppShell";
import { FACTS } from "@/data/facts";
import { useReducedMotion } from "@/lib/hooks";

/** The seal (360x360): the full SHA-256 of the mock forecast file set on a ring. */
function Seal({ hash, frozen }: { hash: string; frozen: string }) {
  const reduced = useReducedMotion();
  const [drawn, setDrawn] = useState(false);
  useEffect(() => { const id = requestAnimationFrame(() => requestAnimationFrame(() => setDrawn(true))); return () => cancelAnimationFrame(id); }, []);
  const R = 146, C = 2 * Math.PI * R;
  const on = drawn || reduced;
  return (
    <svg viewBox="0 0 360 360" className="w-full max-w-[280px] md:max-w-[360px]" role="img" aria-label={`Seal: SHA-256 ${hash} of the forecast frozen ${frozen}`}>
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
      <text x="180" y="150" textAnchor="middle" fontFamily="var(--font-display)" fontWeight="500" fontSize="12" letterSpacing="1" fill="#0A0A0A">FROZEN</text>
      <text x="180" y="170" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="12" fill="#3A3A3A">{frozen}</text>
      <text x="180" y="212" textAnchor="middle" fontFamily="var(--font-display)" fontWeight="500" fontSize="34" letterSpacing="-1" fill="#0A0A0A">SHA-256</text>
    </svg>
  );
}

function CopyHash({ hash }: { hash: string }) {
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
      <code className="mono text-[15px]" title={hash}>{hash.slice(0, 4)}…{hash.slice(-4)}</code>
      <button type="button" onClick={copy} className="tap t-label h-8 min-w-[84px] border border-ink px-3 hover:bg-wash" aria-live="polite">{copied ? "Copied" : "Copy"}</button>
      <a href="/proof/forecast.json" className="t-meta text-ink-2 underline underline-offset-4 hover:text-ink">forecast.json ↗</a>
    </div>
  );
}

type Pair = { baseline: number | null; drawdown: number | null };
type Backtest = {
  status: string; frozen_at: string; forecasts_frozen: number; window_closes: string | null;
  tenders_published_in_window: number | null; hit_rate: Pair; brier_skill: number | null;
  precision_at_k: ({ k: number } & Pair)[]; new_pair_lift: Pair;
};
const fmt = (v: number | null, d = 2) => (v === null ? "—" : v.toFixed(d));

/** A value slot: dashed hairline track while pending; a real bar once the backtest JSON has a number. */
function Slot({ label, v, max = 1, h = 16 }: { label: string; v: number | null; max?: number; h?: number }) {
  return (
    <div className="grid grid-cols-[150px_1fr_48px] items-center gap-3">
      <span className="t-meta text-ink-2">{label}</span>
      <span className="relative block" style={{ height: h }}>
        {v === null
          ? <span className="absolute inset-0 border border-dashed border-line" />
          : <span className="absolute inset-y-0 left-0 bg-ink" style={{ width: `${Math.min(100, (v / max) * 100)}%` }} />}
      </span>
      <span className="mono text-right">{fmt(v)}</span>
    </div>
  );
}

function PrecisionAtK({ rows }: { rows: Backtest["precision_at_k"] }) {
  return (
    <div>
      <h3 className="t-label">Precision@k <span className="t-meta ml-2 text-ink-2">share of top-k alerts that became tenders</span></h3>
      <div className="mt-6 flex h-[120px] items-end gap-6 border-b border-ink" role="img" aria-label="Precision at k = 5, 10, 20, 50: pending backtest">
        {rows.map((r) => (
          <div key={r.k} className="flex h-full flex-1 flex-col items-center justify-end gap-2">
            <span className="mono text-[13px]">{fmt(r.drawdown)}</span>
            <div className="flex w-full max-w-[64px] items-end gap-1.5">
              {[r.baseline, r.drawdown].map((v, j) => (
                <span key={j} className={`block flex-1 ${v === null ? "h-1 border border-dashed border-line" : j ? "bg-ink" : "bg-ghost"}`} style={v === null ? undefined : { height: `${v * 100}px` }} />
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-2 flex gap-6">
        {rows.map((r) => <span key={r.k} className="t-meta flex-1 text-center text-ink-2">k={r.k}</span>)}
      </div>
    </div>
  );
}

const STEPS = [
  { n: "01", title: "Freeze & hash", body: (b: Backtest) => `${b.forecasts_frozen} forecasts frozen ${b.frozen_at}` },
  { n: "02", title: "Wait for tenders", body: (b: Backtest) => (b.tenders_published_in_window === null ? "Published tenders: collecting" : `${b.tenders_published_in_window} published in window`) },
  { n: "03", title: "Score vs baseline", body: () => `Against "same as last time"` },
];

/** /proof — the honest scorecard (5.4). Numbers come from src/data/backtest.json. */
export function ProofView({ hash, frozen, count, backtest }: { hash: string; frozen: string; count: number; backtest: Backtest }) {
  const b = backtest;
  return (
    <>
      <PageHeader kicker="Honest scorecard" title="Proof" />
      <section aria-label="Method" className="border-t border-ink">
        <ol className="page grid gap-0 sm:grid-cols-3">
          {STEPS.map((s, i) => (
            <li key={s.n} className={`flex flex-col gap-2 border-line py-5 sm:py-6 ${i < 2 ? "border-b sm:border-r sm:border-b-0 sm:pr-6" : ""} ${i > 0 ? "sm:pl-6" : ""}`}>
              <span className="t-meta text-ink-2">{s.n}{i < 2 && <span aria-hidden="true" className="ml-2">→</span>}</span>
              <span className="t-h3">{s.title}</span>
              <span className="mono text-[13px] text-ink-2">{s.body(b)}</span>
            </li>
          ))}
        </ol>
      </section>
      <section aria-label="Seal and skill" className="border-t border-ink">
        <div className="page grid gap-10 py-8 md:py-12 lg:grid-cols-12 lg:gap-6">
          <div className="flex flex-col items-center gap-6 lg:col-span-5 lg:items-start">
            <Seal hash={hash} frozen={frozen} />
            <CopyHash hash={hash} />
            <p className="t-meta text-ink-2">Mock file · {count} forecasts · hash computed at build</p>
          </div>
          <div className="flex flex-col justify-center gap-8 lg:col-span-7 lg:border-l lg:border-line lg:pl-12">
            <div>
              <h2 className="t-label">Brier skill vs baseline</h2>
              <p className="t-fig-xl mt-4 h-[0.9em]" style={{ fontFamily: "var(--font-display)", fontFeatureSettings: '"tnum"', color: b.brier_skill === null ? "var(--color-ghost)" : undefined }} aria-label={b.brier_skill === null ? "Pending" : String(b.brier_skill)}>
                {b.brier_skill === null ? (
                  <span aria-hidden="true" className="inline-flex items-end gap-[0.08em] pb-[0.06em]">
                    <span className="inline-block h-[0.045em] w-[0.5em] bg-ghost" />
                    <span className="inline-block size-[0.09em] rounded-full bg-ghost" />
                    <span className="inline-block h-[0.045em] w-[0.5em] bg-ghost" />
                    <span className="inline-block h-[0.045em] w-[0.5em] bg-ghost" />
                  </span>
                ) : (b.brier_skill > 0 ? "+" : "") + b.brier_skill.toFixed(2)}
              </p>
              {b.status === "pending" && <p className="t-meta mt-3 text-mute">Pending backtest</p>}
            </div>
            <div className="flex flex-col gap-3">
              <p className="t-meta text-ink-2">Hit rate: tender published inside the predicted window</p>
              <Slot label="Same as last time" v={b.hit_rate.baseline} />
              <Slot label="Drawdown" v={b.hit_rate.drawdown} />
            </div>
          </div>
        </div>
      </section>
      <section aria-label="Ranking and novelty" className="border-t border-ink">
        <div className="page grid gap-12 py-8 md:py-12 lg:grid-cols-2 lg:gap-12">
          <PrecisionAtK rows={b.precision_at_k} />
          <div>
            <h3 className="t-label">New buyer × category lift <span className="t-meta ml-2 text-ink-2">first-ever purchases</span></h3>
            <div className="mt-6 flex flex-col gap-4" role="img" aria-label="Lift on brand-new buyer and category pairs: pending backtest">
              <Slot label="Baseline" v={b.new_pair_lift.baseline} />
              <Slot label="Drawdown" v={b.new_pair_lift.drawdown} />
            </div>
          </div>
        </div>
      </section>
      <section aria-label="Dataset" className="border-t border-ink">
        <p className="page t-meta py-8 text-ink">
          To be scored on {FACTS.viran.tenders.toLocaleString("en-US")} tenders · {FACTS.viran.countries} countries · {FACTS.viran.withDocuments.toLocaleString("en-US")} with documents
        </p>
      </section>
    </>
  );
}
