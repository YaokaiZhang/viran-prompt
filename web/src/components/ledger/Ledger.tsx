"use client";
import { TALLINN_CASE } from "@/data/sim";
import backtest from "@/data/backtest.json";
import { PageHeader } from "@/components/app/AppShell";
import { Vessel } from "@/components/shared/Vessel";
import { useWidth } from "@/lib/hooks";
import { Term } from "@/components/shared/Term";

/* ---------------- Tallinn: historical case file ---------------- */

/** The one real buyer: what the loans signal would have said, and where the check stands. No live prediction. */
export function CaseFile() {
  const c = TALLINN_CASE;
  const { ref, w: mw } = useWidth<HTMLDivElement>(320);
  const w = Math.max(280, mw);
  const H = 220, axis = 150, padL = 8, padR = 8;
  const months = 36; // Dec 2021 -> Dec 2024
  const x = (m: number) => padL + (m / months) * (w - padL - padR);
  const slots = 5;
  const matches = backtest.tallinn_ted_matches as null | { month: number; title: string }[];
  return (
    <>
      <PageHeader
        kicker="Case file · Real loan from the European Investment Bank · Historical"
        title={c.buyer.replace("City of ", "")}
        right={
          <div className="flex gap-6 md:gap-10">
            <div><p className="t-meta text-ink-2"><Term k="EIB LOAN">European Investment Bank loan</Term></p><p className="t-fig mt-2">{c.amountLabel}</p></div>
            <div><p className="t-meta text-ink-2">Signed</p><p className="t-fig mt-2">{c.signed.toUpperCase()}</p></div>
          </div>
        }
      />
      <section aria-label="Expected tender window" className="border-t border-ink">
        <div className="page grid gap-8 py-8 md:py-10 lg:grid-cols-12 lg:gap-6">
          <div className="flex min-w-0 flex-col items-start gap-4 lg:col-span-3">
            <div className="w-[160px]"><Vessel fill={1} state="healthy" n={24} width={200} height={300} label="The loan pot at signature: full" /></div>
            <span className="t-meta border border-ink px-2 py-1">Real · bank project no. {c.project}</span>
            <a href={c.sourceUrl} target="_blank" rel="noreferrer" className="t-meta inline-flex min-h-11 items-center underline underline-offset-4">The bank&apos;s project sheet ↗</a>
          </div>
          <div className="min-w-0 lg:col-span-9">
            <h2 className="t-label text-ink-2">Bank-loan signal: tenders expected 6-24 months after signature</h2>
            <p className="t-meta mt-2 flex items-center gap-2 text-ink-2"><span className="inline-block h-[14px] w-[10px] border border-dashed border-mute" />Slot for a tender to check · filled once found in the EU tender journal</p>
            <div ref={ref} className="mt-4 w-full overflow-hidden">
              <svg width={w} height={H} viewBox={`0 0 ${w} ${H}`} role="img" aria-label={`Signed ${c.signed}; expected tender window ${c.window.from} to ${c.window.to}; tenders not yet checked.`}>
                <rect x={x(c.window.fromMonth)} y={40} width={x(c.window.toMonth) - x(c.window.fromMonth)} height={axis - 40} fill="#E6F6EE" />
                <line x1={0} x2={w} y1={axis} y2={axis} stroke="#0A0A0A" strokeWidth={1} />
                {Array.from({ length: 4 }, (_, k) => (
                  <g key={k}>
                    <line x1={x(k * 12)} x2={x(k * 12)} y1={axis} y2={axis + 6} stroke="#0A0A0A" strokeWidth={1} />
                    <text x={x(k * 12)} y={axis + 24} textAnchor={k === 0 ? "start" : k === 3 ? "end" : "middle"} fontFamily="var(--font-mono)" fontSize="11" letterSpacing="1.2" fill="#3A3A3A">DEC {2021 + k}</text>
                  </g>
                ))}
                <line x1={x(0) + 1} x2={x(0) + 1} y1={20} y2={axis} stroke="#0A0A0A" strokeWidth={2} />
                <text x={x(0) + 8} y={30} fontFamily="var(--font-mono)" fontSize="11" letterSpacing="1.2" fill="#0A0A0A">SIGNED</text>
                <text x={x(c.window.fromMonth) + 8} y={58} fontFamily="var(--font-mono)" fontSize="11" letterSpacing="1.2" fill="#0E8A57">{c.window.from.toUpperCase()} → {c.window.to.toUpperCase()}</text>
                {Array.from({ length: slots }, (_, i) => {
                  const m = c.window.fromMonth + 2 + (i * (c.window.toMonth - c.window.fromMonth - 4)) / (slots - 1);
                  const hit = matches?.[i];
                  return <rect key={i} x={x(m) - 9} y={axis - 34} width={18} height={24} fill={hit ? "#fff" : "none"} stroke={hit ? "#0A0A0A" : "#8A8A8A"} strokeDasharray={hit ? undefined : "3 3"} strokeWidth={1} />;
                })}
              </svg>
            </div>
            <dl className="mt-6 grid grid-cols-1 border-t border-ink sm:grid-cols-3">
              <div className="border-b border-line py-4 sm:border-r sm:pr-4"><dt className="t-meta text-ink-2">Expected window</dt><dd className="t-h3 mt-2">{c.window.from} – {c.window.to}</dd></div>
              <div className="border-b border-line py-4 sm:border-r sm:px-4"><dt className="t-meta text-ink-2">Tenders found in the EU tender journal</dt>{matches ? <dd className="t-h3 mt-2">{matches.length}</dd> : <><dd className="t-h3 mt-2">Not checked yet</dd><dd className="t-meta mt-1 text-ink-2">Next step: search the journal (TED) for Tallinn, {c.window.from} – {c.window.to}</dd></>}</div>
              <div className="border-b border-line py-4 sm:pl-4"><dt className="t-meta text-ink-2">Live prediction</dt><dd className="t-h3 mt-2">None</dd><dd className="t-meta mt-1 text-ink-2">Window closed Dec 2023</dd></div>
            </dl>
          </div>
        </div>
      </section>
    </>
  );
}
