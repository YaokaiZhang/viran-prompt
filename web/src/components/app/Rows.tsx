"use client";
import Link from "next/link";
import type { Stop } from "@/data/real";
import { RuleTags } from "@/components/shared/Rule";
import { ProbPips } from "@/components/shared/bits";
import { Term } from "@/components/shared/Term";
import { eur } from "@/lib/motion";
import type { Tier } from "@/data/real";
import { fmtMoney, fmtMonth, fmtWindow, fmtWindowShort, shortReason, TIER_LABEL, TIER_TIP, type Scored } from "@/lib/real";

export const ROW_COLS = "md:grid-cols-[28px_minmax(0,1fr)_176px_148px_96px_116px_80px]";

/** Model tier: "Likely" (solid) or "Watch" (outline). Hover explains it. */
export function TierTag({ t }: { t: Tier }) {
  return (
    <span title={TIER_TIP[t]} className={`t-meta inline-flex h-5 items-center gap-1.5 border px-1.5 whitespace-nowrap ${t === "likely" ? "border-flow bg-flow text-paper" : "border-flow text-flow"}`}>
      <span aria-hidden="true" className={`block h-1.5 w-1.5 ${t === "likely" ? "bg-paper" : "border border-flow"}`} />
      {TIER_LABEL[t]}
    </span>
  );
}

/** "MAR 27" */
const shortMonth = (ym: string) => fmtWindowShort({ from: ym, to: ym });

const TIP_WINDOW = "When the call is expected to be published.";
const TIP_CHANCE = "Chance the buyer publishes at least one call in this category during the 3-month window (not per month).";
const TIP_WHY = "Model tier, and the biggest reason behind the score, in short. Open a row for all 3 reasons, their weights and the notices behind them.";
const TIP_VALUE = "The last value the buyer published for this kind of purchase, as published.";
const TIP_EV = "Chance in window × your win chance × value × your margin − cost of bidding. Open a row to see each step.";

export function BidHeader() {
  return (
    <div className={`t-meta hidden h-12 items-center gap-4 border-b border-ink leading-tight text-ink-2 md:grid ${ROW_COLS}`}>
      <span>#</span><span>Buyer / what they&apos;ll buy</span><span><Term k={TIP_WHY}>Why</Term></span><span><Term k={TIP_WINDOW}>Window · peak</Term></span><span className="leading-[1.7]"><Term k={TIP_CHANCE}>Chance in window</Term></span><span className="text-right"><Term k={TIP_VALUE} align="right">Value</Term></span><span className="text-right"><Term k={TIP_EV} align="right">Expected €</Term></span>
    </div>
  );
}

export function BidRow({ a, rank, hot, onHover, onOpen }: { a: Scored; rank: number; hot: boolean; onHover: (id: string | null) => void; onOpen: (id: string, el: HTMLElement) => void }) {
  const neg = a.ev !== null && a.ev < 0;
  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={`${a.buyer}, ${a.cpv_label}: ${a.tier ? `${TIER_LABEL[a.tier]}, ` : ""}expected ${fmtWindow(a.window)}, ${Math.round(a.pWindow * 100)}% chance${a.ev !== null ? `, expected ${eur(a.ev)}` : ""}. Open detail.`}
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
        <span className="t-body block truncate font-medium" title={a.buyer}>{a.buyer}</span>
        <span className="t-body block truncate text-ink-2"><span className="mono mr-2 text-[12px] text-ink">{a.country}</span>{a.cpv_label}</span>
      </span>
      <span className={`t-fig-sm flex items-center justify-end pt-0.5 text-right md:order-7 md:pt-0 ${a.ev === null ? "text-mute" : neg ? "text-stop" : "text-flow"}`}>
        {a.ev === null ? <span title="No value published">—</span> : eur(a.ev)}
      </span>
      <span className="col-span-2 col-start-2 flex flex-wrap items-center gap-3 md:contents">
        <span className="flex min-w-0 flex-col gap-1 md:order-3">
          {a.tier ? <span className="flex items-center gap-1.5"><TierTag t={a.tier} /></span> : <RuleTags ks={a.rules} />}
          {a.reasons?.[0] && <span className="t-meta hidden truncate normal-case tracking-normal text-ink-2 md:block" title={a.reasons.map((r) => r.text).join(" · ")}>{shortReason(a.reasons[0].text)}</span>}
        </span>
        <span className="flex flex-col whitespace-nowrap md:order-4" title={fmtWindow(a.window)}>
          <span className="mono text-[12px]">{fmtWindowShort(a.window)}</span>
          {a.peak_month && <span className="t-meta text-ink-2" title={`Highest chance in ${fmtMonth(a.peak_month)}: ${Math.round(a.probability * 100)}% that month`}>peak {shortMonth(a.peak_month)} · {Math.round(a.probability * 100)}%</span>}
        </span>
        <span className="md:order-5"><ProbPips p={a.pWindow} /></span>
      </span>
      <span className="hidden text-right md:order-6 md:block">
        <span className="mono block text-[13px]">{fmtMoney(a.value, a.currency)}</span>
        {a.capped
          ? <span className="t-meta block text-ink-2" title="Large values are usually multi-year ceilings; counted up to €50M.">capped at {eur(a.valueUsed!, 0)}</span>
          : a.converted && a.valueEur !== null && <span className="t-meta block text-ink-2" title="Rough rate, only to rank">≈ {eur(a.valueEur)}</span>}
      </span>
    </div>
  );
}

export function StopRow({ s }: { s: Stop }) {
  return (
    <Link
      href={`/ledger/${s.buyer_slug}`}
      className="relative grid grid-cols-[18px_minmax(0,1fr)_auto] items-start gap-x-3 gap-y-1 border-b border-[#F2C9C0] bg-stop-wash py-3 pr-3 pl-5 transition-colors duration-[240ms] hover:bg-[#F8DDD6]"
    >
      <span aria-hidden="true" className="hatch-stop absolute inset-y-0 left-0 w-[3px]" />
      <span className="mono text-[13px] text-stop" aria-hidden="true">⊘</span>
      <span className="min-w-0">
        <span className="t-body block truncate font-medium" title={s.buyer}>{s.buyer}</span>
        <span className="t-body block truncate text-ink-2"><span className="mono mr-2 text-[12px] text-ink">{s.country}</span>{s.cpv_label}</span>
      </span>
      <span className="mono pt-0.5 text-right text-[13px] text-stop" title={`${s.awards_counted} awards with a published bid count, each with one bid`}>{s.awards_counted} awards,<br />1 bidder each</span>
      {s.incumbent && <span className="t-meta col-span-2 col-start-2 truncate text-stop" title={s.incumbent}>Usual winner: {s.incumbent}</span>}
    </Link>
  );
}
