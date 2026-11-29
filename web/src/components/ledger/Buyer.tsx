"use client";
import Link from "next/link";
import { useState } from "react";
import type { Buyer, BuyerNotice, Case, Stop } from "@/data/real";
import { REAL_CASES } from "@/data/real";
import { PageHeader } from "@/components/app/AppShell";
import { RuleTags } from "@/components/shared/Rule";
import { ProbPips } from "@/components/shared/bits";
import { useWidth } from "@/lib/hooks";
import { eur } from "@/lib/motion";
import { TierTag } from "@/components/app/Rows";
import { countryName, fmtDate, fmtMoney, fmtMonth, fmtWindow, fmtWindowShort, monthIndex, NOW_MONTH, SCORED, sourceName, STOPS, type Scored } from "@/lib/real";

type NType = BuyerNotice["type"];
const LANES: { t: NType; label: string }[] = [
  { t: "prior_info", label: "PLANNED" },
  { t: "competition", label: "CALL" },
  { t: "award", label: "AWARD" },
  { t: "modification", label: "CHANGE" },
  { t: "cancellation", label: "CANCELLED" },
];
const TYPE_LABEL: Record<NType, string> = { prior_info: "Planned purchase", competition: "Call for tenders", award: "Award", modification: "Change", cancellation: "Cancelled" };
const MAX_SPAN = 60; // months shown on the axis at most

/** Day position in fractional months. */
const at = (d: string) => monthIndex(d.slice(0, 7)) + (Number(d.slice(8, 10) || 15) - 1) / 30;

function Timeline({ b, alerts, cases }: { b: Buyer; alerts: Scored[]; cases: Case[] }) {
  const { ref, w: mw } = useWidth<HTMLDivElement>(1200);
  const w = Math.max(720, mw);
  const lanes = LANES.filter((l) => l.t === "competition" || b.notices.some((n) => n.type === l.t));
  const padL = 96, padR = 16, top = 34, lane = 40;
  const H = top + lanes.length * lane + 34;
  const now = monthIndex(NOW_MONTH) + 26 / 30;
  const end = Math.max(now + 3, ...alerts.map((a) => monthIndex(a.window.to) + 1), ...cases.map((c) => (c.predicted_window ? monthIndex(c.predicted_window.to) + 1 : 0))) + 1;
  const first = Math.min(...b.notices.map((n) => at(n.date)), ...cases.map((c) => (c.predicted_window ? monthIndex(c.predicted_window.from) : now)));
  const start = Math.floor(Math.max(first - 1, end - MAX_SPAN));
  const earlier = b.notices.filter((n) => at(n.date) < start).length;
  const x = (m: number) => padL + ((m - start) / (end - start)) * (w - padL - padR);
  const ly = (t: NType) => top + lanes.findIndex((l) => l.t === t) * lane + lane / 2;
  const callY = ly("competition");
  const [tip, setTip] = useState<{ x: number; y: number; title: string; sub: string } | null>(null);
  const short = end - start <= 30;
  const step = short ? 3 : 12;
  const ticks = Array.from({ length: Math.ceil((end - start) / step) + 1 }, (_, k) => (Math.ceil(start / step) + k) * step).filter((m) => m >= start && m <= end);
  const MON = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
  const tickLabel = (m: number) => (short ? `${MON[m % 12]} ${String(Math.floor(m / 12)).slice(2)}` : String(m / 12));
  const tenderRefs = new Set(cases.filter((c) => c.outcome === "hit").map((c) => c.tender?.notice_ref).filter(Boolean));
  const signalRefs = new Set(cases.filter((c) => c.outcome === "hit").map((c) => c.signal?.notice_ref).filter(Boolean));
  const marked = (n: BuyerNotice) => tenderRefs.has(n.notice_ref) || signalRefs.has(n.notice_ref);
  const visible = b.notices.filter((n) => at(n.date) >= start).sort((p, q) => Number(marked(p)) - Number(marked(q)));

  return (
    <div className="relative">
      <div ref={ref} className="w-full">
        <svg width={w} height={H} viewBox={`0 0 ${w} ${H}`} role="img" aria-label={`Timeline of ${b.notices.length} notices by this buyer, with ${alerts.length} expected call window(s) ahead`}>
          {/* future */}
          <rect x={x(now)} y={top - 22} width={x(end) - x(now)} height={H - top - 12} fill="#F5F5F3" />
          {ticks.map((m) => (
            <g key={m}>
              <line x1={x(m)} x2={x(m)} y1={top - 8} y2={H - 26} stroke="#E4E4E4" />
              <text x={x(m) + 4} y={H - 10} fontFamily="var(--font-mono)" fontSize="11" letterSpacing="1.2" fill="#3A3A3A">{tickLabel(m)}</text>
            </g>
          ))}
          {alerts.length === 0 && <text x={x(end) - 8} y={top - 10} textAnchor="end" fontFamily="var(--font-mono)" fontSize="10.5" letterSpacing="1" fill="#8A8A8A">NO CALL FLAGGED AHEAD</text>}
          {lanes.map((l) => (
            <g key={l.t}>
              <line x1={padL} x2={w - padR} y1={ly(l.t)} y2={ly(l.t)} stroke="#E4E4E4" />
              <text x={0} y={ly(l.t) + 4} fontFamily="var(--font-mono)" fontSize="11" letterSpacing="1.2" fill={l.t === "cancellation" ? "#D23A1E" : "#3A3A3A"}>{l.label}</text>
            </g>
          ))}
          {/* past checks: the window Drawdown predicted at the cut-off */}
          {cases.filter((c) => c.predicted_window).map((c) => {
            const x0 = x(monthIndex(c.predicted_window!.from)), x1 = x(monthIndex(c.predicted_window!.to) + 1);
            const hit = c.outcome === "hit";
            return (
              <g key={c.id}>
                <rect x={x0} y={callY - 13} width={x1 - x0} height={26} fill="none" stroke={hit ? "#0E8A57" : "#8A8A8A"} strokeDasharray="4 3" />
                <text x={x0 + 4} y={callY - 18} fontFamily="var(--font-mono)" fontSize="10.5" letterSpacing="1" fill={hit ? "#0E8A57" : "#3A3A3A"}>{hit ? "PREDICTED · CAME TRUE" : "PREDICTED · DID NOT COME"}</text>
              </g>
            );
          })}
          {/* ahead: expected call windows */}
          {alerts.map((a) => {
            const x0 = x(monthIndex(a.window.from)), x1 = x(monthIndex(a.window.to) + 1);
            const t = `${a.cpv_label} · ${fmtWindow(a.window)}`;
            return (
              <g key={a.id} onMouseEnter={() => setTip({ x: (x0 + x1) / 2, y: callY - 18, title: `Expected call · ${t}`, sub: `${Math.round(a.pWindow * 100)}% chance in window` })} onMouseLeave={() => setTip(null)}>
                <rect x={x0} y={callY - 13} width={x1 - x0} height={26} fill="#1DBF73" fillOpacity={0.28} stroke="#0E8A57" />
                <text x={x0 + 4} y={callY - 18} fontFamily="var(--font-mono)" fontSize="10.5" letterSpacing="1" fill="#0E8A57">{a.tier ? `${a.tier.toUpperCase()} · ` : "EXPECTED · "}{Math.round(a.pWindow * 100)}%</text>
                {x1 - x0 > 96 && <text x={x0 + 6} y={callY + 4} fontFamily="var(--font-mono)" fontSize="10.5" letterSpacing="1" fill="#0A0A0A">{fmtWindowShort(a.window)}</text>}
              </g>
            );
          })}
          {visible.map((n, i) => {
            const cx = x(at(n.date)), cy = ly(n.type);
            const isTender = tenderRefs.has(n.notice_ref);
            const isSignal = signalRefs.has(n.notice_ref);
            const mark = n.type === "cancellation"
              ? <path d={`M${cx - 4} ${cy - 4}L${cx + 4} ${cy + 4}M${cx - 4} ${cy + 4}L${cx + 4} ${cy - 4}`} stroke="#D23A1E" strokeWidth={1.5} />
              : <rect x={cx - 4} y={cy - 4} width={8} height={8} fill={n.type === "competition" ? (isTender ? "#1DBF73" : "#0A0A0A") : "#fff"} stroke="#0A0A0A" />;
            const sub = `${fmtDate(n.date)} · ${TYPE_LABEL[n.type]}${n.value ? ` · ${fmtMoney(n.value, n.currency)}` : ""}`;
            const g = (
              <g onMouseEnter={() => setTip({ x: cx, y: cy - 10, title: n.title ?? TYPE_LABEL[n.type], sub })} onMouseLeave={() => setTip(null)}>
                <circle cx={cx} cy={cy} r={9} fill="transparent" />
                {(isTender || isSignal) && <circle cx={cx} cy={cy} r={8} fill="none" stroke="#0E8A57" strokeWidth={1.5} />}
                {mark}
                {(isTender || isSignal) && <text x={isTender ? cx - 13 : cx} y={isTender ? cy + 4 : cy + 22} textAnchor={isTender ? "end" : "middle"} fontFamily="var(--font-mono)" fontSize="10" letterSpacing="1" fill="#0E8A57">{isTender ? "CALL CAME" : "SIGNAL"}</text>}
              </g>
            );
            return n.url ? <a key={i} href={n.url} target="_blank" rel="noreferrer" aria-label={`${n.title ?? TYPE_LABEL[n.type]}, ${sub}`}>{g}</a> : <g key={i}>{g}</g>;
          })}
          <g className="now-pulse"><line x1={x(now)} x2={x(now)} y1={top - 22} y2={H - 26} stroke="#0A0A0A" /></g>
          <text x={x(now) + 6} y={top - 10} fontFamily="var(--font-mono)" fontSize="11" letterSpacing="1.2" fill="#0A0A0A">NOW</text>
          {earlier > 0 && <text x={padL} y={top - 10} fontFamily="var(--font-mono)" fontSize="10.5" letterSpacing="1" fill="#8A8A8A">← {earlier} EARLIER</text>}
        </svg>
      </div>
      {tip && (
        <div className="tip-in pointer-events-none absolute z-20 max-w-[420px] -translate-x-1/2 -translate-y-full border border-ink bg-paper px-3 py-2" style={{ left: Math.min(Math.max(tip.x, 210), w - 210), top: tip.y }}>
          <p className="line-clamp-2 text-[13px] font-medium">{tip.title}</p>
          <p className="mono mt-0.5 text-[12px] text-ink-2">{tip.sub}</p>
        </div>
      )}
    </div>
  );
}

function AlertCard({ a }: { a: Scored }) {
  return (
    <Link href={`/app?alert=${a.id}`} className="group flex flex-col gap-3 border border-line p-4 transition-colors hover:border-ink hover:bg-flow-wash">
      <div className="flex items-center justify-between gap-3">{a.tier ? <TierTag t={a.tier} /> : <RuleTags ks={a.rules} />}<span className="mono text-[12px]">{fmtWindow(a.window)}</span></div>
      <p className="t-h3 text-[18px]">{a.cpv_label}</p>
      {a.peak_month && <p className="t-meta text-ink-2">Peak {fmtMonth(a.peak_month)} · {Math.round(a.probability * 100)}% that month</p>}
      {a.reasons && a.reasons.length > 0 && (
        <ul className="flex flex-col gap-1 border-l-2 border-line pl-3 text-[13px] leading-snug text-ink-2">
          {a.reasons.map((r) => <li key={r.text}>{r.text}</li>)}
        </ul>
      )}
      <div className="flex items-center justify-between gap-3">
        <ProbPips p={a.pWindow} />
        <span className={`t-fig-sm ${a.ev === null ? "text-mute" : a.ev < 0 ? "text-stop" : "text-flow"}`}>{a.ev === null ? "no value" : eur(a.ev)}</span>
      </div>
      <span className="t-meta text-ink-2 group-hover:text-ink">Open in bid book →</span>
    </Link>
  );
}

function StopCard({ s }: { s: Stop }) {
  return (
    <div className="relative flex flex-col gap-2 border border-[#F2C9C0] bg-stop-wash p-4 pl-5">
      <span aria-hidden="true" className="hatch-stop absolute inset-y-0 left-0 w-[3px]" />
      <p className="t-label text-stop">⊘ Don&apos;t bid · {s.cpv_label}</p>
      <p className="text-[14px] leading-snug">A strong incumbent: {s.incumbent ? <span className="font-medium">{s.incumbent.replace(/\.$/, "")}</span> : "one supplier"} won {s.incumbent_wins} of the last {s.awards_counted} awards, each with a single bid.</p>
      <ul className="t-meta flex flex-wrap gap-x-3 gap-y-1 text-ink-2">
        {s.evidence.filter((e) => e.url).map((e) => <li key={e.notice_ref}><a href={e.url!} target="_blank" rel="noreferrer" className="underline underline-offset-4 hover:text-ink">{fmtDate(e.date)} ↗</a></li>)}
      </ul>
    </div>
  );
}

function CaseCard({ c }: { c: Case }) {
  const hit = c.outcome === "hit";
  return (
    <div className={`flex flex-col gap-2 border p-4 ${hit ? "border-flow" : "border-line"}`}>
      <p className={`t-label ${hit ? "text-flow" : "text-ink-2"}`}>{hit ? "✓ Past check · came true" : c.outcome === "missed" ? "Past check · missed" : "Past check · false alarm"}</p>
      <p className="t-h3 text-[18px]">{c.cpv_label}</p>
      <p className="text-[14px] leading-snug text-ink-2">
        {c.reasons
          ? c.summary
          : hit && c.signal && c.tender
          ? <>Flagged on {fmtDate(c.cutoff)} from data before that day. Call published {fmtDate(c.tender.date)}, {c.lead_days_from_cutoff} days later.</>
          : c.outcome === "false_alarm" ? <>Flagged on {fmtDate(c.cutoff)} ({fmtWindow(c.predicted_window!)}); no call came by 26 Nov 2026.</>
          : c.tender ? <>Call published {fmtDate(c.tender.date)}; no rule had flagged it.</> : c.summary}
      </p>
      {c.reasons && c.reasons.length > 0 && <p className="t-meta text-ink-2 normal-case tracking-normal">Top reason then: {c.reasons[0].text}</p>}
      {c.tender?.url && <a href={c.tender.url} target="_blank" rel="noreferrer" className="t-meta text-ink-2 underline underline-offset-4 hover:text-ink">The call · {sourceName(c.tender.notice_ref)} ↗</a>}
    </div>
  );
}

function NoticeList({ notices }: { notices: BuyerNotice[] }) {
  const [all, setAll] = useState(false);
  const rows = [...notices].reverse();
  const shown = all ? rows : rows.slice(0, 12);
  return (
    <>
      <table className="w-full table-fixed">
        <caption className="sr-only">Notices, newest first</caption>
        <thead>
          <tr className="t-meta border-b border-ink text-left text-ink-2">
            <th className="w-[120px] py-3 font-normal">Date</th><th className="w-[150px] font-normal">Type</th><th className="font-normal">Title</th><th className="w-[140px] text-right font-normal">Value</th>
          </tr>
        </thead>
        <tbody>
          {shown.map((n) => (
            <tr key={n.notice_ref} className="border-b border-line text-[14px]">
              <td className="mono py-2.5 text-[12px] text-ink-2">{fmtDate(n.date)}</td>
              <td className={`t-meta ${n.type === "cancellation" ? "text-stop" : "text-ink-2"}`}>{TYPE_LABEL[n.type]}</td>
              <td className="truncate pr-4" title={n.title ?? ""}>
                {n.url ? <a href={n.url} target="_blank" rel="noreferrer" className="hover:underline">{n.title ?? n.notice_ref} <span className="text-ink-2">↗</span></a> : (n.title ?? n.notice_ref)}
              </td>
              <td className="mono text-right text-[13px]">{fmtMoney(n.value, n.currency)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length > 12 && <button type="button" onClick={() => setAll((v) => !v)} className="tap t-label mt-4 underline underline-offset-4">{all ? "Show fewer" : `Show all ${rows.length}`}</button>}
    </>
  );
}

/** /ledger/[buyer] — a real buyer: its notices on a time axis, Drawdown's expected windows ahead, and its alerts, stops and past checks. */
export function BuyerView({ slug, b }: { slug: string; b: Buyer }) {
  const alerts = SCORED.filter((a) => a.buyer_slug === slug);
  const stops = STOPS.filter((s) => s.buyer_slug === slug);
  const cases = REAL_CASES.cases.filter((c) => c.buyer_slug === slug);
  const long = b.name.length > 28;
  const shown = b.notices.length;
  return (
    <>
      <PageHeader
        kicker={`Buyer · ${countryName(b.country)} · ${b.notice_count} public notices`}
        title={<span className={`block [overflow-wrap:anywhere] ${long ? "max-w-[22ch] text-[clamp(32px,3.4vw,56px)] leading-[0.95]" : ""}`}>{b.name}</span>}
        right={
          <div className="flex shrink-0 gap-6 md:gap-10">
            <div><p className="t-meta text-ink-2">Calls expected</p><p className="t-fig mt-2 text-flow">{alerts.length}</p></div>
            <div><p className="t-meta text-ink-2">Don&apos;t bid</p><p className={`t-fig mt-2 ${stops.length ? "text-stop" : "text-mute"}`}>{stops.length}</p></div>
            <div><p className="t-meta text-ink-2">Past checks</p><p className={`t-fig mt-2 ${cases.length ? "" : "text-mute"}`}>{cases.length}</p></div>
          </div>
        }
      />
      <section aria-labelledby="tl-title" className="border-t border-ink">
        <div className="page py-6 md:py-8">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-3">
            <h2 id="tl-title" className="t-label text-ink-2">Their notices, and the next call we expect</h2>
            <p className="t-meta text-mute">{shown < b.notice_count ? `Latest ${shown} of ${b.notice_count} · ` : ""}Hover for detail · click to open the notice</p>
          </div>
          <Timeline b={b} alerts={alerts} cases={cases} />
        </div>
      </section>
      {(alerts.length > 0 || stops.length > 0 || cases.length > 0) && (
        <section aria-label="Alerts" className="border-t border-ink">
          <div className="page grid gap-4 py-6 md:grid-cols-2 md:py-8 xl:grid-cols-3">
            {alerts.map((a) => <AlertCard key={a.id} a={a} />)}
            {stops.map((s) => <StopCard key={s.id} s={s} />)}
            {cases.map((c) => <CaseCard key={c.id} c={c} />)}
          </div>
        </section>
      )}
      <section aria-labelledby="notices-title" className="border-t border-ink">
        <div className="page pt-6 pb-16 md:pt-8">
          <h2 id="notices-title" className="t-label mb-2 text-ink-2">All notices · newest first</h2>
          <NoticeList notices={b.notices} />
        </div>
      </section>
    </>
  );
}

/** /ledger — every real buyer named in an alert, a stop or a past check. */
export function BuyerIndex({ buyers }: { buyers: [string, Buyer][] }) {
  return (
    <>
      <PageHeader kicker="Every buyer in an alert, a don't-bid item or a past check" title="Buyers" />
      <section className="border-t border-ink">
        <div className="page pb-16">
          <table className="w-full table-fixed">
            <thead>
              <tr className="t-meta border-b border-ink text-left text-ink-2">
                <th className="py-3 font-normal">Buyer</th><th className="w-[160px] font-normal">Country</th>
                <th className="w-[140px] text-right font-normal">Calls expected</th><th className="w-[110px] text-right font-normal">Don&apos;t bid</th><th className="w-[120px] text-right font-normal">Past checks</th><th className="w-[110px] text-right font-normal">Notices</th>
              </tr>
            </thead>
            <tbody>
              {buyers.map(([slug, b]) => (
                <tr key={slug} className="border-b border-line text-[15px] hover:bg-wash">
                  <td className="truncate py-0 pr-4"><Link href={`/ledger/${slug}`} className="block truncate py-3 font-medium" title={b.name}>{b.name}</Link></td>
                  <td className="t-meta text-ink-2">{countryName(b.country)}</td>
                  <td className={`mono text-right ${b.alerts.length ? "text-flow" : "text-mute"}`}>{b.alerts.length || "—"}</td>
                  <td className={`mono text-right ${b.stops.length ? "text-stop" : "text-mute"}`}>{b.stops.length || "—"}</td>
                  <td className={`mono text-right ${b.cases.length ? "" : "text-mute"}`}>{b.cases.length || "—"}</td>
                  <td className="mono text-right text-ink-2">{b.notice_count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

