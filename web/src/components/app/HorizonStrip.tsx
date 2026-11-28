"use client";
import { useMemo, useState } from "react";
import { useWidth } from "@/lib/hooks";
import { fmtMonth, monthIndex, NOW_MONTH, type Scored } from "@/lib/real";

const MON = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const ymOf = (i: number) => `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`;

/**
 * Bid book hero: calls expected per month (sum of the alerts' chances for that month).
 * Hovering a row lights up its window; clicking a month filters the list to alerts open that month.
 */
export function HorizonStrip({ alerts, hovered, month, onMonth }: { alerts: Scored[]; hovered: string | null; month: string | null; onMonth: (m: string | null) => void }) {
  const { ref, w: measured } = useWidth<HTMLDivElement>(1200);
  const w = Math.max(640, measured);
  const H = 168, axis = 132, top = 22, padL = 0, padR = 0;
  const start = monthIndex(NOW_MONTH);
  const last = Math.min(start + 14, Math.max(start + 13, ...alerts.map((a) => monthIndex(a.window.to))));
  const n = last - start + 1;
  const bw = (w - padL - padR) / n;
  const x = (i: number) => padL + (i - start) * bw;
  const [tip, setTip] = useState<number | null>(null);

  const bars = useMemo(() => {
    return Array.from({ length: n }, (_, k) => {
      const i = start + k;
      const open = alerts.filter((a) => monthIndex(a.window.from) <= i && i <= monthIndex(a.window.to));
      const ym = ymOf(i);
      // model alerts: sum of each alert's chance in this month; rule-based fallback: monthly chance while the window is open
      const calls = alerts.reduce((s, a) => s + (a.p_month ? a.p_month[ym] ?? 0 : monthIndex(a.window.from) <= i && i <= monthIndex(a.window.to) ? a.probability : 0), 0);
      return { i, open: open.length, calls };
    });
  }, [alerts, n, start]);
  const max = Math.max(1, ...bars.map((b) => b.calls));
  const hot = alerts.find((a) => a.id === hovered) ?? null;
  const tb = tip !== null ? bars.find((b) => b.i === tip) : null;

  return (
    <div className="relative">
      <div ref={ref} className="w-full">
        <svg width={w} height={H} viewBox={`0 0 ${w} ${H}`} role="group" aria-label="Calls expected per month over the coming months">
          {hot && (
            <rect x={x(monthIndex(hot.window.from))} y={top - 14} width={(Math.min(last, monthIndex(hot.window.to)) - monthIndex(hot.window.from) + 1) * bw} height={axis - top + 14} fill="#E6F6EE" />
          )}
          {bars.map((b) => {
            const h = b.i === start ? 0 : ((axis - top - 10) * b.calls) / max;
            const ym = ymOf(b.i);
            const sel = month === ym;
            const inHot = hot && monthIndex(hot.window.from) <= b.i && b.i <= monthIndex(hot.window.to);
            return (
              <g key={b.i}
                role={b.i === start ? undefined : "button"}
                tabIndex={b.i === start ? undefined : 0}
                aria-pressed={b.i === start ? undefined : sel}
                aria-label={b.i === start ? undefined : `${fmtMonth(ym)}: ${b.open} alerts open, about ${b.calls.toFixed(1)} calls expected`}
                className={b.i === start ? "" : "cursor-pointer outline-none"}
                onMouseEnter={() => setTip(b.i)} onMouseLeave={() => setTip(null)}
                onClick={() => b.i !== start && onMonth(sel ? null : ym)}
                onKeyDown={(e) => { if ((e.key === "Enter" || e.key === " ") && b.i !== start) { e.preventDefault(); onMonth(sel ? null : ym); } }}>
                <rect x={x(b.i)} y={top} width={bw} height={axis - top} fill="transparent" />
                {h > 0 && <rect x={x(b.i) + 3} y={axis - h} width={bw - 6} height={h} fill={sel || inHot ? "#1DBF73" : month ? "#C9C9C9" : "#0A0A0A"} opacity={tip === b.i && !sel ? 0.75 : 1} />}
                <line x1={x(b.i)} x2={x(b.i)} y1={axis} y2={axis + ((b.i % 12) === 0 ? 8 : 4)} stroke={(b.i % 12) === 0 ? "#0A0A0A" : "#C9C9C9"} />
                <text x={x(b.i) + bw / 2} y={axis + 18} textAnchor="middle" fontFamily="var(--font-mono)" fontSize="10.5" letterSpacing="1" fill={sel ? "#0E8A57" : "#3A3A3A"}>{MON[b.i % 12]}</text>
                {(b.i % 12 === 0 || b.i === start) && <text x={x(b.i) + bw / 2} y={axis + 32} textAnchor="middle" fontFamily="var(--font-mono)" fontSize="10.5" letterSpacing="1" fill="#8A8A8A">{Math.floor(b.i / 12)}</text>}
              </g>
            );
          })}
          <line x1={0} x2={w} y1={axis} y2={axis} stroke="#0A0A0A" />
          <g className="now-pulse"><line x1={x(start) + bw / 2} x2={x(start) + bw / 2} y1={top - 14} y2={axis} stroke="#0A0A0A" /></g>
          <text x={x(start) + bw / 2 + 6} y={top - 4} fontFamily="var(--font-mono)" fontSize="11" letterSpacing="1.2" fill="#0A0A0A">NOW</text>
        </svg>
      </div>
      {tb && tb.i !== start && (
        <div className="tip-in pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-full border border-ink bg-paper px-3 py-2 whitespace-nowrap" style={{ left: Math.min(Math.max(x(tb.i) + bw / 2, 120), w - 120), top: top + 6 }}>
          <p className="text-[13px] font-medium">{fmtMonth(ymOf(tb.i))}</p>
          <p className="mono mt-0.5 text-[12px] text-flow">~{tb.calls.toFixed(1)} calls expected · {tb.open} alerts open</p>
        </div>
      )}
    </div>
  );
}
