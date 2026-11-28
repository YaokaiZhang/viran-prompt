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

/** Pending bar pair: dashed outline, no fill, value "—". Never a fake number. */
function PendingBar({ label, tone }: { label: string; tone: "ghost" | "ink" }) {
  return (
    <div className="grid grid-cols-[150px_1fr_40px] items-center gap-3">
      <span className="t-meta text-ink-2">{label}</span>
      <span className={`block h-4 border border-dashed ${tone === "ink" ? "border-ink" : "border-ghost"}`} />
      <span className="mono text-right">—</span>
    </div>
  );
}

function PrecisionAtK() {
  return (
    <div>
      <h2 className="t-label">Precision@k</h2>
      <div className="mt-6 flex h-[180px] items-end gap-6 border-b border-ink" role="img" aria-label="Precision at k = 5, 10, 20, 50: pending backtest">
        {[5, 10, 20, 50].map((k) => (
          <div key={k} className="flex h-full flex-1 flex-col items-center justify-end gap-2">
            <span className="mono text-[13px]">—</span>
            <div className="flex h-[70%] w-full max-w-[64px] items-end gap-1.5">
              <span className="block h-full flex-1 border border-dashed border-ghost" />
              <span className="block h-full flex-1 border border-dashed border-ink" />
            </div>
          </div>
        ))}
      </div>
      <div className="mt-2 flex gap-6">
        {[5, 10, 20, 50].map((k) => <span key={k} className="t-meta flex-1 text-center text-ink-2">k={k}</span>)}
      </div>
    </div>
  );
}

/** /proof — the honest scorecard (5.4). */
export function ProofView({ hash, frozen, count }: { hash: string; frozen: string; count: number }) {
  return (
    <>
      <PageHeader kicker="Honest scorecard" title="Proof" right={<p className="t-meta text-ink-2">Pending backtest</p>} />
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
              <p className="t-fig-xl mono mt-4 text-mute" style={{ fontFamily: "var(--font-mono)", letterSpacing: "-0.02em" }} aria-label="Pending">–.––</p>
            </div>
            <div className="flex flex-col gap-3">
              <PendingBar label="Same as last time" tone="ghost" />
              <PendingBar label="Drawdown" tone="ink" />
            </div>
          </div>
        </div>
      </section>
      <section aria-label="Ranking and novelty" className="border-t border-ink">
        <div className="page grid gap-12 py-8 md:py-12 lg:grid-cols-2 lg:gap-12">
          <PrecisionAtK />
          <div>
            <h2 className="t-label">New buyer × category lift</h2>
            <div className="mt-6 flex flex-col gap-4" role="img" aria-label="Lift on brand-new buyer and category pairs: pending backtest">
              <div className="grid grid-cols-[150px_1fr_40px] items-center gap-3"><span className="t-meta text-ink-2">Baseline</span><span className="block h-12 border border-dashed border-ghost" /><span className="mono text-right">—</span></div>
              <div className="grid grid-cols-[150px_1fr_40px] items-center gap-3"><span className="t-meta text-ink-2">Drawdown</span><span className="block h-12 border border-dashed border-ink" /><span className="mono text-right">—</span></div>
            </div>
            <p className="t-meta mt-4 text-ink-2">A same-as-last-time model scores zero here by design.</p>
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
