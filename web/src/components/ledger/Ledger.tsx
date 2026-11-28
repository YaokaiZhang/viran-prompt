"use client";
import { useEffect, useState } from "react";
import type { Ledger, Pot } from "@/data/sim";
import { potState, monthLabel } from "@/data/sim";
import { PageHeader } from "@/components/app/AppShell";
import { Vessel } from "@/components/shared/Vessel";
import { Sheet } from "@/components/shared/Sheet";
import { useMedia, useTween, useWidth } from "@/lib/hooks";
import { eur } from "@/lib/motion";

const nextDraw = (pots: Pot[]) => {
  const ms = pots.flatMap((p) => p.predicted.map((x) => x.month));
  return ms.length ? Math.max(1, Math.round(Math.min(...ms))) : null;
};

/* ---------------- Pot row (hero) ---------------- */
function PotCell({ pot, i, selected, onSelect }: { pot: Pot; i: number; selected: boolean; onSelect: () => void }) {
  const st = potState(pot);
  const target = pot.balance / pot.original;
  const fill = useTween(target, 900, i * 120);
  const [drip, setDrip] = useState(false);
  useEffect(() => { const t = setTimeout(() => setDrip(true), 900 + i * 120); return () => clearTimeout(t); }, [i]);
  const empty = st === "empty";
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={`flex w-[calc((100%-32px)/2.3)] shrink-0 snap-start flex-col items-start text-left transition-colors duration-[240ms] md:w-auto ${selected ? "bg-flow-wash" : "hover:bg-wash"}`}
    >
      <div className="mx-auto w-full max-w-[160px] px-2 pt-3">
        <Vessel fill={fill} state={st} drip={drip && st === "drawing"} label={`${pot.type}: ${Math.round(target * 100)}% of ${eur(pot.original)} left`} />
      </div>
      <div className="w-full border-t border-ink px-2 pt-3 pb-4">
        <p className="t-meta text-ink-2">{pot.type}</p>
        <p className={`t-fig mt-2 ${empty ? "text-stop" : ""}`}>
          {pot.capUsed !== undefined ? `${pot.capUsed}%` : eur(pot.balance)}
          <span className="t-meta mt-1 block text-ink-2 md:ml-2 md:mt-0 md:inline md:align-middle">{pot.capUsed !== undefined ? "used" : `of ${eur(pot.original)}`}</span>
        </p>
        <p className="mono mt-2 text-[12px]">{pot.deadline}</p>
        <p className="mono mt-1 text-[12px] text-ink-2">{pot.burn ? `BURN ${eur(pot.burn)}/MO` : "NO BURN"}</p>
        {empty && <p className="t-meta mt-3 text-stop">⊘ Empty — stop bidding</p>}
        {pot.real && <p className="t-meta mt-3 text-flow">{pot.real}</p>}
      </div>
    </button>
  );
}

/* ---------------- Drawdown timeline ---------------- */
const LANE = 52;
function DrawdownTimeline({ pots, selected, onSelect }: { pots: Pot[]; selected: string | null; onSelect: (id: string) => void }) {
  const phone = !useMedia("(min-width: 768px)", true);
  const { ref, w: mw } = useWidth<HTMLDivElement>(1200);
  const w = Math.max(phone ? 760 : 600, mw);
  const padL = 64, padR = 24, top = 24;
  const H = top + pots.length * LANE + 28;
  const x = (m: number) => padL + (Math.min(24, Math.max(0, m)) / 24) * (w - padL - padR);
  const [tip, setTip] = useState<{ x: number; y: number; text: string } | null>(null);

  return (
    <div className="relative">
      <div ref={ref} className="scroll-x relative snap-x snap-mandatory">
        <div className="pointer-events-none absolute inset-y-0 left-0 flex" style={{ width: w }} aria-hidden="true">
          {Array.from({ length: 8 }, (_, q) => <div key={q} className="snap-start" style={{ width: q === 0 ? x(3) : x(3) - x(0) }} />)}
        </div>
        <svg width={w} height={H} viewBox={`0 0 ${w} ${H}`} role="img" aria-label="Each pot's balance over the next 24 months, with predicted tenders as sheets and hard deadlines as red rules">
          {Array.from({ length: 9 }, (_, k) => {
            const m = k * 3;
            return (
              <g key={m}>
                <line x1={x(m)} x2={x(m)} y1={top - 8} y2={H - 24} stroke="#E4E4E4" strokeWidth={1} />
                <text x={x(m)} y={H - 8} textAnchor={m === 24 ? "end" : m === 0 ? "start" : "middle"} fontFamily="var(--font-mono)" fontSize="11" letterSpacing="1.2" fill="#3A3A3A">{m === 0 ? "NOW" : m === 24 ? "+24 MO" : monthLabel(m, true)}</text>
              </g>
            );
          })}
          {pots.map((p, li) => {
            const y0 = top + li * LANE, base = y0 + LANE - 8, hMax = LANE - 16;
            const st = potState(p);
            const bal = (m: number) => (p.deadlineAt !== null && m >= p.deadlineAt ? 0 : Math.max(0, p.balance - p.burn * m));
            const pts = Array.from({ length: 49 }, (_, k) => k / 2).map((m) => [x(m), base - (bal(m) / p.original) * hMax] as const);
            const area = `M${x(0)} ${base} ` + pts.map(([px, py]) => `L${px.toFixed(1)} ${py.toFixed(1)}`).join(" ") + ` L${x(24)} ${base} Z`;
            const edge = pts.map(([px, py], k) => `${k ? "L" : "M"}${px.toFixed(1)} ${py.toFixed(1)}`).join(" ");
            const stopAt = st === "empty" ? Math.max(0, p.deadlineAt ?? 0) : p.type === "EU RRF" && p.deadlineAt !== null ? p.deadlineAt : null;
            const sel = selected === p.id;
            return (
              <g key={p.id} onClick={() => onSelect(p.id)} className="cursor-pointer">
                <rect x={0} y={y0} width={w} height={LANE} fill={sel ? "#E6F6EE" : "transparent"} />
                <line x1={padL} x2={w - padR} y1={base} y2={base} stroke="#C9C9C9" strokeWidth={1} />
                <text x={0} y={base - 4} fontFamily="var(--font-mono)" fontSize="11" letterSpacing="1.2" fill={st === "empty" ? "#D23A1E" : "#0A0A0A"}>{p.lane}</text>
                <path d={area} fill="#0A0A0A" fillOpacity={0.12} />
                <path d={edge} fill="none" stroke="#0A0A0A" strokeWidth={1} />
                {stopAt !== null && (
                  <g>
                    <line x1={x(stopAt) + (stopAt === 0 ? 1 : 0)} x2={x(stopAt) + (stopAt === 0 ? 1 : 0)} y1={y0 + 4} y2={base + 4} stroke="#D23A1E" strokeWidth={2} />
                    <text x={x(stopAt) + 8} y={y0 + 16} fontFamily="var(--font-mono)" fontSize="11" letterSpacing="1.2" fill="#D23A1E">⊘ {st === "empty" ? "EMPTY" : "CLIFF"}</text>
                  </g>
                )}
                {p.predicted.map((t, k) => {
                  const cx = x(t.month), cy = y0 + LANE / 2 - 4;
                  const r = 13, c = 2 * Math.PI * r;
                  const text = `${t.title.toUpperCase()} · ~${eur(t.value, 1)} · P ${t.p.toFixed(2)} · SIGNAL: ${t.signal}`;
                  return (
                    <g
                      key={k}
                      tabIndex={0}
                      role="button"
                      aria-label={text}
                      onMouseEnter={() => setTip({ x: cx, y: cy - 22, text })}
                      onMouseLeave={() => setTip(null)}
                      onFocus={() => setTip({ x: cx, y: cy - 22, text })}
                      onBlur={() => setTip(null)}
                    >
                      <circle cx={cx} cy={cy} r={r} fill="#fff" stroke="#E4E4E4" strokeWidth={2} />
                      <circle cx={cx} cy={cy} r={r} fill="none" stroke="#0E8A57" strokeWidth={2} strokeDasharray={`${c * t.p} ${c}`} transform={`rotate(-90 ${cx} ${cy})`} />
                      <Sheet x={cx - 6} y={cy - 8} w={12} h={16} color="#0A0A0A" strokeWidth={1} />
                    </g>
                  );
                })}
              </g>
            );
          })}
          <g className="now-pulse"><line x1={x(0)} x2={x(0)} y1={top - 12} y2={H - 24} stroke="#0A0A0A" strokeWidth={1} /></g>
        </svg>
        {tip && (
          <div className="tip-in t-meta pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full border border-ink bg-wash px-2 py-1.5 text-[12px] whitespace-nowrap text-ink" style={{ left: Math.min(Math.max(tip.x, 160), w - 160), top: tip.y }}>
            {tip.text}
          </div>
        )}
      </div>
    </div>
  );
}

/* ---------------- Pot table ---------------- */
function PotTable({ pots, selected, onSelect }: { pots: Pot[]; selected: string | null; onSelect: (id: string) => void }) {
  const next = (p: Pot) => (p.predicted.length ? p.predicted.reduce((a, b) => (a.month < b.month ? a : b)) : null);
  return (
    <>
      <table className="hidden w-full md:table">
        <caption className="sr-only">Pots of committed money</caption>
        <thead>
          <tr className="t-meta border-b border-ink text-left text-ink-2">
            <th className="py-3 font-normal">Name</th><th className="font-normal">Type</th>
            <th className="text-right font-normal">Balance</th><th className="pl-6 font-normal">Deadline</th>
            <th className="text-right font-normal">Burn / mo</th><th className="pl-6 font-normal">Next drawdown</th><th className="text-right font-normal">P</th>
          </tr>
        </thead>
        <tbody>
          {pots.map((p) => {
            const n = next(p);
            const st = potState(p);
            return (
              <tr
                key={p.id}
                tabIndex={0}
                aria-selected={selected === p.id}
                onClick={() => onSelect(p.id)}
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSelect(p.id); } }}
                className={`t-body h-12 cursor-pointer border-b border-line transition-colors ${selected === p.id ? "bg-flow-wash" : "hover:bg-wash"}`}
              >
                <td className="pr-4">{p.name}</td>
                <td className="t-meta text-ink-2">{p.type}</td>
                <td className={`mono text-right ${st === "empty" ? "text-stop" : ""}`}>{eur(p.balance)}</td>
                <td className="mono pl-6 text-[13px]">{p.deadline}</td>
                <td className="mono text-right">{p.burn ? eur(p.burn) : "—"}</td>
                <td className="pl-6">{n ? <span>{n.title} <span className="mono text-[13px] text-ink-2">~{Math.max(1, Math.round(n.month))} MO</span></span> : st === "empty" ? <span className="t-meta text-stop">⊘ Stop bidding</span> : "—"}</td>
                <td className="mono text-right">{n ? n.p.toFixed(2) : "—"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <ul className="md:hidden">
        {pots.map((p) => {
          const n = next(p);
          const st = potState(p);
          return (
            <li key={p.id} className="border-b border-line">
              <button type="button" onClick={() => onSelect(p.id)} aria-pressed={selected === p.id} className={`grid w-full grid-cols-[1fr_auto] gap-1 py-3 text-left ${selected === p.id ? "bg-flow-wash" : ""}`}>
                <span className="t-body font-medium">{p.name}</span>
                <span className={`mono text-right ${st === "empty" ? "text-stop" : ""}`}>{eur(p.balance)}</span>
                <span className="t-meta text-ink-2">{p.type} · {p.deadline}</span>
                <span className="mono text-right text-[13px] text-ink-2">{n ? `P ${n.p.toFixed(2)}` : st === "empty" ? "⊘" : "—"}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );
}

/** /ledger/[buyer] — linked PotRow + DrawdownTimeline + PotTable (5.2). */
export function LedgerView({ ledger }: { ledger: Ledger }) {
  const [selected, setSelected] = useState<string | null>(null);
  const toggle = (id: string) => setSelected((s) => (s === id ? null : id));
  const committed = ledger.pots.reduce((s, p) => s + p.original, 0);
  const nd = nextDraw(ledger.pots);
  const long = ledger.buyer.length > 12;
  return (
    <>
      <PageHeader
        kicker={`Ledger / ${ledger.code}`}
        title={<span className={long ? "block text-[clamp(36px,4.6vw,72px)]" : ""}>{ledger.buyer}</span>}
        right={
          <div className="flex gap-6 md:gap-10">
            <div><p className="t-meta text-ink-2">Pots</p><p className="t-fig mt-2">{ledger.pots.length}</p></div>
            <div><p className="t-meta text-ink-2">Committed</p><p className="t-fig mt-2">{eur(committed, 0)}</p></div>
            <div><p className="t-meta text-ink-2">Next draw</p><p className="t-fig mt-2 text-flow">{nd ? `~${nd} mo` : "—"}</p></div>
          </div>
        }
      />
      <section aria-label="Pots" className="border-t border-ink">
        <div className="page">
          <div className={`scroll-x -mx-4 flex snap-x snap-mandatory scroll-px-4 gap-4 px-4 py-6 md:mx-0 md:grid md:gap-6 md:px-0 md:py-8`} style={{ gridTemplateColumns: `repeat(${Math.max(ledger.pots.length, 3)}, minmax(0, 1fr))` }}>
            {ledger.pots.map((p, i) => <PotCell key={p.id} pot={p} i={i} selected={selected === p.id} onSelect={() => toggle(p.id)} />)}
          </div>
        </div>
      </section>
      <section aria-labelledby="tl-title" className="border-t border-ink">
        <div className="page py-6 md:py-8">
          <h2 id="tl-title" className="t-label mb-4 text-ink-2">Drawdown timeline</h2>
          <DrawdownTimeline pots={ledger.pots} selected={selected} onSelect={toggle} />
        </div>
      </section>
      <section aria-labelledby="table-title" className="border-t border-ink">
        <div className="page pt-6 pb-16 md:pt-8">
          <h2 id="table-title" className="t-label mb-2 text-ink-2">Pot table</h2>
          <PotTable pots={ledger.pots} selected={selected} onSelect={toggle} />
        </div>
      </section>
    </>
  );
}
