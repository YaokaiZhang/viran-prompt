"use client";
import Link from "next/link";
import type { Alert, Stop } from "@/data/sim";
import { SignalTags } from "@/components/shared/Signal";
import { ProbPips } from "@/components/shared/bits";
import { VesselMini } from "@/components/shared/Vessel";
import { Term } from "@/components/shared/Term";
import { eur } from "@/lib/motion";

export const ROW_COLS = "md:grid-cols-[28px_minmax(0,1fr)_132px_56px_56px_92px_48px]";

export function BidHeader() {
  return (
    <div className={`t-meta hidden h-9 items-center gap-4 border-b border-ink text-ink-2 md:grid ${ROW_COLS}`}>
      <span>#</span><span>Buyer / category</span><span>Signal</span><span><Term k="LEAD">Lead</Term></span><span><Term k="P(T)">P(T)</Term></span><span className="text-right"><Term k="EV" align="right">EV</Term></span><span>Pot</span>
    </div>
  );
}

export function BidRow({ a, rank, hot, onHover, onOpen }: { a: Alert; rank: number; hot: boolean; onHover: (id: string | null) => void; onOpen: (id: string, el: HTMLElement) => void }) {
  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={`${a.buyer}, ${a.category}, expected value ${eur(a.ev)}, lead about ${a.lead} months. Open detail.`}
      onMouseEnter={() => onHover(a.id)}
      onMouseLeave={() => onHover(null)}
      onFocus={() => onHover(a.id)}
      onBlur={() => onHover(null)}
      onClick={(e) => onOpen(a.id, e.currentTarget)}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onOpen(a.id, e.currentTarget); } }}
      className={`grid cursor-pointer grid-cols-[24px_minmax(0,1fr)_auto] items-start gap-x-3 gap-y-2 py-4 transition-[background-color,transform] duration-[240ms] ease-[var(--ease-out)] md:h-16 md:items-center md:gap-4 md:py-0 md:hover:translate-x-1 ${ROW_COLS} ${hot ? "bg-flow-wash" : "hover:bg-wash"}`}
    >
      <span className="mono pt-0.5 text-[12px] text-ink-2 md:order-1 md:pt-0">{String(rank).padStart(2, "0")}</span>
      <span className="min-w-0 md:order-2">
        <span className="t-body block truncate font-medium">{a.buyer}</span>
        <span className="t-body block truncate text-ink-2">{a.category}</span>
      </span>
      <span className="t-fig-sm flex items-center justify-end gap-1 pt-0.5 text-right md:order-6 md:pt-0">
        <span className="max-md:text-[18px]">{eur(a.ev)}</span><span className="text-flow" aria-hidden="true">↓</span>
      </span>
      <span className="col-span-2 col-start-2 flex flex-wrap items-center gap-3 md:contents">
        <span className="md:order-3"><SignalTags ks={a.signals} /></span>
        <span className="mono text-[13px] md:order-4">~{a.lead} MO</span>
        <span className="md:order-5"><ProbPips p={a.pTender} /></span>
        {a.wildcard && <span className="t-meta text-flow md:hidden">{a.wildcard}</span>}
      </span>
      <span className="hidden md:order-7 md:flex md:justify-center"><VesselMini fill={a.pot.remaining} state={a.pot.state} w={16} h={24} label={`${a.pot.name}: ${Math.round(a.pot.remaining * 100)}% left`} /></span>
    </div>
  );
}

export function StopRow({ s }: { s: Stop }) {
  return (
    <Link
      href={`/ledger/${s.slug}`}
      className="relative grid grid-cols-[18px_minmax(0,1fr)_auto] items-start gap-x-3 gap-y-2 border-b border-[#F2C9C0] bg-stop-wash py-3 pr-3 pl-5 transition-colors duration-[240ms] hover:bg-[#F8DDD6]"
    >
      <span aria-hidden="true" className="hatch-stop absolute inset-y-0 left-0 w-[3px]" />
      <span className="mono text-[13px] text-stop" aria-hidden="true">⊘</span>
      <span className="min-w-0">
        <span className="t-body block truncate font-medium">{s.buyer}</span>
        <span className="t-body block truncate text-ink-2">{s.category}</span>
      </span>
      <span className="t-fig-sm pt-0.5 text-right text-stop">{eur(s.ev)}</span>
      <span className="col-span-2 col-start-2 flex flex-wrap items-center gap-3">
        <SignalTags ks={s.signals} tone="stop" />
        <span className="t-meta text-stop">{s.reason}</span>
      </span>
    </Link>
  );
}
