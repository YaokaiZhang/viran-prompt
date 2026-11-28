"use client";
import { TALLINN_CASE } from "@/data/sim";
import backtest from "@/data/backtest.json";
import { PageHeader } from "@/components/app/AppShell";
import { Vessel } from "@/components/shared/Vessel";
import { useState } from "react";
import { useWidth } from "@/lib/hooks";
import { fmtDate } from "@/lib/real";

type TedCall = { month: number; date: string; title: string; buyer: string; notice_ref: string; url: string };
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
  const matches = (backtest.tallinn_ted_matches ?? []) as TedCall[];
  const inWindow = matches.filter((m) => m.month >= c.window.fromMonth && m.month <= c.window.toMonth);
  const perMonth = new Map<number, number>();
  matches.forEach((m) => perMonth.set(m.month, (perMonth.get(m.month) ?? 0) + 1));
  const [all, setAll] = useState(false);
  const shown = all ? matches : inWindow.filter((_, i) => i % Math.max(1, Math.floor(inWindow.length / 6)) === 0).slice(0, 6);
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
            <p className="t-meta mt-2 flex items-center gap-2 text-ink-2"><span className="inline-block h-[10px] w-[4px] bg-ink" />Tallinn construction calls on TED, per month · not proven to be loan-funded</p>
            <div ref={ref} className="mt-4 w-full overflow-hidden">
              <svg width={w} height={H} viewBox={`0 0 ${w} ${H}`} role="img" aria-label={`Signed ${c.signed}; expected tender window ${c.window.from} to ${c.window.to}; ${matches.length} Tallinn construction calls on TED from Dec 2021 to Dec 2024, ${inWindow.length} of them inside the window.`}>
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
                {[...perMonth].map(([m, n]) => (
                  <rect key={m} x={x(Math.min(m + 0.5, months - 0.3)) - 2} y={axis - n * 7} width={4} height={n * 7 - 1} fill="#0A0A0A" />
                ))}
              </svg>
            </div>
            <dl className="mt-6 grid grid-cols-1 border-t border-ink sm:grid-cols-3">
              <div className="border-b border-line py-4 sm:border-r sm:pr-4"><dt className="t-meta text-ink-2">Expected window</dt><dd className="t-h3 mt-2">{c.window.from} – {c.window.to}</dd></div>
              <div className="border-b border-line py-4 sm:border-r sm:px-4"><dt className="t-meta text-ink-2">Tallinn construction calls on TED</dt><dd className="t-h3 mt-2">{inWindow.length} in the window</dd><dd className="t-meta mt-1 text-ink-2">{matches.length} from Dec 2021 to Dec 2024</dd></div>
              <div className="border-b border-line py-4 sm:pl-4"><dt className="t-meta text-ink-2">Live prediction</dt><dd className="t-h3 mt-2">None</dd><dd className="t-meta mt-1 text-ink-2">Window closed Dec 2023</dd></div>
            </dl>
          </div>
        </div>
      </section>
      {matches.length > 0 && (
        <section aria-labelledby="ted-title" className="border-t border-ink">
          <div className="page pt-6 pb-16 md:pt-8">
            <div className="mb-2 flex flex-wrap items-baseline justify-between gap-3">
              <h2 id="ted-title" className="t-label text-ink-2">Tallinn construction calls after the loan · not proven to be loan-funded</h2>
              <p className="t-meta text-mute">{all ? `All ${matches.length}` : `A few of the ${inWindow.length} in ${c.window.from} – ${c.window.to}`} · from TED</p>
            </div>
            <table className="w-full table-fixed">
              <caption className="sr-only">Calls for construction works on TED by City of Tallinn bodies</caption>
              <thead>
                <tr className="t-meta border-b border-ink text-left text-ink-2">
                  <th className="w-[120px] py-3 font-normal">Date</th><th className="font-normal">Title</th><th className="w-[300px] font-normal">Buyer</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((m) => (
                  <tr key={m.notice_ref} className="border-b border-line text-[14px]">
                    <td className="mono py-2.5 text-[12px] text-ink-2">{fmtDate(m.date)}</td>
                    <td className="truncate pr-4" title={m.title}><a href={m.url} target="_blank" rel="noreferrer" className="hover:underline">{m.title} <span className="text-ink-2">↗</span></a></td>
                    <td className="t-meta truncate text-ink-2" title={m.buyer}>{m.buyer}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <button type="button" onClick={() => setAll((v) => !v)} className="tap t-label mt-4 underline underline-offset-4">{all ? "Show fewer" : `Show all ${matches.length}`}</button>
          </div>
        </section>
      )}
    </>
  );
}
