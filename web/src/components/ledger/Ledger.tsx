"use client";
import { useEffect, useState } from "react";
import type { Ledger, Pot } from "@/data/sim";
import { potState, monthLabel, TALLINN_CASE, POT_LABEL, SIGNAL_LABEL } from "@/data/sim";
import backtest from "@/data/backtest.json";
import { PageHeader } from "@/components/app/AppShell";
import { Vessel } from "@/components/shared/Vessel";
import { Sheet } from "@/components/shared/Sheet";
import { useMedia, useTween, useWidth } from "@/lib/hooks";
import { Legend, Term } from "@/components/shared/Term";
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
      className={`flex min-w-0 flex-col items-start text-left transition-colors duration-[240ms] md:w-auto ${selected ? "bg-flow-wash" : "hover:bg-wash"}`}
    >
      <div className="mx-auto w-full max-w-[200px] px-2 pt-3">
        <Vessel fill={fill} state={st} n={24} width={200} height={300} drip={drip && st === "drawing"} label={`${POT_LABEL[pot.type]}: ${Math.round(target * 100)}% of ${eur(pot.original)} left`} />
      </div>
      <div className="w-full border-t border-ink px-2 pt-3 pb-4">
        <p className={`t-meta ${empty ? "text-stop" : "text-ink-2"}`}>{POT_LABEL[pot.type]}</p>
        {empty ? (
          <>
            <p className="t-fig mt-2 text-stop max-md:!text-[22px]"><span className="mr-1 align-[0.12em] text-[0.55em]">⊘</span>Empty</p>
            <p className="mono mt-2 text-[12px] text-stop max-md:text-[10px]">€0 LEFT OF {eur(pot.original)} · STOP BIDDING</p>
          </>
        ) : pot.capUsed !== undefined ? (
          <>
            <p className="t-fig mt-2 max-md:!text-[22px]">{pot.capUsed}% <span className="t-meta align-middle text-ink-2">used</span></p>
            <p className="mono mt-2 text-[12px] text-ink-2 max-md:text-[10px]">{eur(pot.balance)} LEFT OF {eur(pot.original)} LIMIT</p>
          </>
        ) : (
          <>
            <p className="t-fig mt-2 max-md:!text-[22px]">{eur(pot.balance)} <span className="t-meta align-middle text-ink-2">left</span></p>
            <p className="mono mt-2 text-[12px] text-ink-2 max-md:text-[10px]">OF {eur(pot.original)} · {pot.deadline ? `SPEND BY ${pot.deadline}` : "NO SPEND-BY DATE"}</p>
          </>
        )}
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
      <p className="t-meta mb-3 flex flex-wrap items-center gap-x-6 gap-y-1 text-ink-2" aria-hidden="true">
        <span className="inline-flex items-center gap-2"><svg width="22" height="12"><path d="M0 2 L22 9 V12 H0Z" fill="#0A0A0A" fillOpacity={0.12} /><path d="M0 2 L22 9" stroke="#0A0A0A" /></svg>Money left in the fund</span>
        <span className="inline-flex items-center gap-2"><svg width="16" height="16"><circle cx="8" cy="8" r="7" fill="#fff" stroke="#E4E4E4" strokeWidth={1.5} /><path d="M8 1 A7 7 0 0 1 14.6 10.3" fill="none" stroke="#0E8A57" strokeWidth={1.5} /></svg>Expected tender · green ring = chance</span>
        <span className="inline-flex items-center gap-2"><span className="inline-block h-3 w-[2px] bg-stop" />Spend-by date / fund empty</span>
      </p>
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
            const stopAt = st === "empty" ? 0 : p.type === "EU RRF" && p.deadlineAt !== null ? p.deadlineAt : null;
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
                    <text x={x(stopAt) + 8} y={y0 + 16} fontFamily="var(--font-mono)" fontSize="11" letterSpacing="1.2" fill="#D23A1E">⊘ {st === "empty" ? "EMPTY NOW · STOP BIDDING" : "SPEND BY 31 DEC"}</text>
                  </g>
                )}
                {p.predicted.map((t, k) => {
                  const cx = x(t.month), cy = y0 + LANE / 2 - 4;
                  const r = 13, c = 2 * Math.PI * r;
                  const text = `${t.title} · ~${eur(t.value, 1)} contract · ${Math.round(t.p * 100)}% chance · in ~${Math.round(t.month)} mo · ${SIGNAL_LABEL[t.signal]}`;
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
            <th className="text-right font-normal">Left / total</th><th className="pl-6 font-normal">Spend by</th>
            <th className="text-right font-normal"><Term k="SPEND RATE">Spend rate</Term> / mo</th><th className="pl-6 font-normal">Next expected tender</th><th className="text-right font-normal"><Term k="CHANCE" align="right">Chance</Term></th>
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
                <td className={`t-meta ${st === "empty" ? "text-stop" : "text-ink-2"}`}>{POT_LABEL[p.type]}</td>
                <td className={`mono text-right ${st === "empty" ? "text-stop" : ""}`}>{eur(p.balance)} <span className="text-[12px] text-ink-2">/ {eur(p.original)}</span></td>
                <td className="mono pl-6 text-[13px]">{p.deadline ?? "—"}</td>
                <td className="mono text-right">{p.burn ? eur(p.burn) : "—"}</td>
                <td className="pl-6">{n ? <span>{n.title} <span className="mono text-[13px] text-ink-2">~{Math.max(1, Math.round(n.month))} MO</span></span> : st === "empty" ? <span className="t-meta text-stop">⊘ Stop bidding</span> : "—"}</td>
                <td className="mono text-right">{n ? `${Math.round(n.p * 100)}%` : "—"}</td>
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
                <span className="t-meta text-ink-2">{POT_LABEL[p.type]} · {p.deadline ?? "NO DEADLINE"}</span>
                <span className="mono text-right text-[13px] text-ink-2">{n ? `${Math.round(n.p * 100)}%` : st === "empty" ? "⊘" : "—"}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );
}

/** One line under the jars: what the selected fund means for a supplier. */
function FundNote({ pot }: { pot: Pot | null }) {
  if (!pot) return <p className="t-meta pb-6 text-ink-2">Click a fund to highlight it in the timeline and the table below.</p>;
  const st = potState(pot);
  const n = pot.predicted.length ? pot.predicted.reduce((a, b) => (a.month < b.month ? a : b)) : null;
  return (
    <p className={`t-body pb-6 ${st === "empty" ? "text-stop" : ""}`} aria-live="polite">
      <span className="font-medium">{pot.name}.</span>{" "}
      {st === "empty"
        ? `Empty: €0 left of ${eur(pot.original)}. No new tender can be paid from it, so stop bidding on it.`
        : pot.capUsed !== undefined
          ? `${pot.capUsed}% of the contract's spending limit is used, at ${eur(pot.burn)} a month. When it hits 100%, the buyer must re-tender.`
          : `${eur(pot.balance)} left of ${eur(pot.original)}${pot.burn ? `, spending ${eur(pot.burn)} a month` : ""}.${n ? ` Next expected tender: ${n.title.toLowerCase()} in ~${Math.round(n.month)} months (${Math.round(n.p * 100)}% chance).` : ""}`}
    </p>
  );
}

/** /ledger/[buyer] — linked PotRow + DrawdownTimeline + PotTable (5.2). */
export function LedgerView({ ledger }: { ledger: Ledger }) {
  const [selected, setSelected] = useState<string | null>(null);
  const toggle = (id: string) => setSelected((s) => (s === id ? null : id));
  const committed = ledger.pots.reduce((s, p) => s + p.original, 0);
  const left = ledger.pots.reduce((s, p) => s + p.balance, 0);
  const nd = nextDraw(ledger.pots);
  const long = ledger.buyer.length > 12;
  return (
    <>
      <PageHeader
        kicker={`Buyer funds · ${ledger.code}`}
        title={<span className={long ? "block text-[clamp(36px,4.6vw,72px)]" : ""}>{ledger.buyer.split(" ").slice(0, -1).join(" ")} <span className="whitespace-nowrap">{ledger.buyer.split(" ").slice(-1)}</span></span>}
        right={
          <div className="flex gap-6 md:gap-10">
            <div><p className="t-meta text-ink-2">Funds</p><p className="t-fig mt-2">{ledger.pots.length}</p></div>
            <div><p className="t-meta text-ink-2">Left to spend</p><p className="t-fig mt-2">{eur(left)}<span className="mono ml-2 text-[0.4em] text-ink-2">OF {eur(committed, 0)}</span></p></div>
            <div><p className="t-meta text-ink-2">Next tender</p><p className="t-fig mt-2 text-flow">{nd ? <>~{nd}<span className="mono ml-1 text-[0.5em] uppercase">MO</span></> : "—"}</p></div>
            <div className="self-start"><Legend terms={["SPEND RATE", "CHANCE", "EU RECOVERY FUND", "EIB LOAN", "SPEND LIMIT", "BUYER CODES"]} /></div>
          </div>
        }
      />
      <section aria-label="Pots" className="border-t border-ink">
        <div className="page">
          <div className="potrow grid gap-x-2 gap-y-4 py-6 md:gap-6 md:py-8" style={{ ["--cols" as string]: Math.max(ledger.pots.length, 3), ["--pcols" as string]: Math.min(ledger.pots.length, 3) }}>
            {ledger.pots.map((p, i) => <PotCell key={p.id} pot={p} i={i} selected={selected === p.id} onSelect={() => toggle(p.id)} />)}
          </div>
          <FundNote pot={ledger.pots.find((p) => p.id === selected) ?? null} />
        </div>
      </section>
      <section aria-labelledby="tl-title" className="border-t border-ink">
        <div className="page py-6 md:py-8">
          <h2 id="tl-title" className="t-label mb-3 text-ink-2">Money left and expected tenders · next 24 months</h2>
          <DrawdownTimeline pots={ledger.pots} selected={selected} onSelect={toggle} />
        </div>
      </section>
      <section aria-labelledby="table-title" className="border-t border-ink">
        <div className="page pt-6 pb-16 md:pt-8">
          <h2 id="table-title" className="t-label mb-2 text-ink-2">All funds</h2>
          <PotTable pots={ledger.pots} selected={selected} onSelect={toggle} />
        </div>
      </section>
    </>
  );
}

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
