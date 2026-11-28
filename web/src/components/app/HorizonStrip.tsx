"use client";
import { useMemo } from "react";
import type { Alert, Stop } from "@/data/sim";
import { monthLabel } from "@/data/sim";
import { useMedia, useWidth } from "@/lib/hooks";
import { eur } from "@/lib/motion";

/**
 * Bid book hero (5.1): now -> +24 months. Positive alerts float above the axis (area ~ EV),
 * stop alerts sit below it, hatched, at the month their pot empties.
 */
export function HorizonStrip({
  alerts,
  stops,
  hovered,
  onHover,
  onOpen,
}: {
  alerts: Alert[];
  stops: Stop[];
  hovered: string | null;
  onHover: (id: string | null) => void;
  onOpen: (id: string, el: Element) => void;
}) {
  const phone = !useMedia("(min-width: 768px)", true);
  const { ref, w: measured } = useWidth<HTMLDivElement>(1200);
  const w = Math.max(phone ? 720 : 600, measured);
  const H = phone ? 136 : 160;
  const axis = phone ? 72 : 96;
  const padL = 44, padR = 20;
  const x = (m: number) => padL + (Math.min(24, Math.max(0, m)) / 24) * (w - padL - padR);
  const maxEv = Math.max(1, ...alerts.map((a) => a.ev));
  const scale = phone ? 0.7 : 1;

  const placed = useMemo(() => {
    const lanes = phone ? [axis - 18, axis - 40, axis - 62] : [axis - 22, axis - 50, axis - 78];
    const out: { a: Alert; cx: number; cy: number; r: number }[] = [];
    [...alerts].sort((p, q) => q.ev - p.ev).forEach((a) => {
      const r = (4 + 12 * Math.sqrt(a.ev / maxEv)) * scale;
      const jit = ((parseInt(a.id.slice(1), 10) * 37) % 9) / 9 - 0.45;
      const cx = x(a.lead + jit * 0.8);
      let lane = lanes.findIndex((ly) => out.every((o) => o.cy !== ly || Math.abs(o.cx - cx) > o.r + r + 4));
      if (lane < 0) lane = out.length % 3;
      out.push({ a, cx, cy: lanes[lane], r });
    });
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [alerts, w, phone, maxEv]);

  const stopPlaced = useMemo(() => {
    const out: { s: Stop; cx: number; cy: number }[] = [];
    [...stops].sort((a, b) => a.emptyAt - b.emptyAt).forEach((s) => {
      const cx = x(s.emptyAt) + 12;
      const near = out.filter((o) => Math.abs(o.cx - cx) < 14).length;
      out.push({ s, cx, cy: axis + (phone ? 18 : 22) + near * 15 });
    });
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stops, w, phone]);

  return (
    <div ref={ref} className="scroll-x w-full snap-x">
      <svg width={w} height={H} viewBox={`0 0 ${w} ${H}`} role="group" aria-label="Horizon: expected tenders over the next 24 months above the line, stop alerts below it">
        {/* month ticks */}
        {Array.from({ length: 25 }, (_, m) => (
          <g key={m}>
            <line x1={x(m)} x2={x(m)} y1={axis} y2={axis + (m % 3 === 0 ? 6 : 3)} stroke={m % 3 === 0 ? "#0A0A0A" : "#C9C9C9"} strokeWidth={1} />
            {m % 3 === 0 && m > 0 && m < 24 && (
              <text x={x(m)} y={H - 6} textAnchor="middle" fontFamily="var(--font-mono)" fontSize="11" letterSpacing="1.2" fill="#3A3A3A">{monthLabel(m, true)}</text>
            )}
          </g>
        ))}
        <text x={x(24)} y={H - 6} textAnchor="end" fontFamily="var(--font-mono)" fontSize="11" letterSpacing="1.2" fill="#3A3A3A">+24 MO</text>
        <line x1={padL - 8} x2={w - padR + 4} y1={axis} y2={axis} stroke="#0A0A0A" strokeWidth={1} />
        {/* NOW */}
        <g className="now-pulse">
          <line x1={x(0)} x2={x(0)} y1={8} y2={H - 20} stroke="#0A0A0A" strokeWidth={1} />
        </g>
        <text x={x(0) - 6} y={18} textAnchor="end" fontFamily="var(--font-mono)" fontSize="11" letterSpacing="1.2" fill="#0A0A0A">NOW</text>

        {placed.map(({ a, cx, cy, r }, i) => {
          const hot = hovered === a.id;
          return (
            <g
              key={a.id}
              role="button"
              tabIndex={0}
              aria-label={`${a.buyer}: expected value ${eur(a.ev)}, about ${a.lead} months`}
              className="dot-drop cursor-pointer outline-none"
              style={{ animationDelay: `${i * 30}ms` }}
              onMouseEnter={() => onHover(a.id)}
              onMouseLeave={() => onHover(null)}
              onFocus={() => onHover(a.id)}
              onBlur={() => onHover(null)}
              onClick={(e) => onOpen(a.id, e.currentTarget)}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onOpen(a.id, e.currentTarget); } }}
            >
              <circle cx={cx} cy={cy} r={Math.max(r + 6, 11)} fill="transparent" />
              <circle cx={cx} cy={cy} r={r} fill="#1DBF73" fillOpacity={0.85} stroke={hot ? "#0A0A0A" : "#0E8A57"} strokeWidth={hot ? 2 : 1} />
              {hot && <circle cx={cx} cy={cy} r={r + 5} fill="none" stroke="#0A0A0A" strokeWidth={1} />}
            </g>
          );
        })}
        {stopPlaced.map(({ s, cx, cy }, i) => (
          <g key={s.id} className="dot-drop" style={{ animationDelay: `${(placed.length + i) * 30}ms` }}>
            <title>{`${s.buyer}: ${s.reason}`}</title>
            <circle cx={cx} cy={cy} r={6} fill="url(#hatch-stop)" stroke="#D23A1E" strokeWidth={1} />
            <line x1={cx - 3.5} y1={cy + 3.5} x2={cx + 3.5} y2={cy - 3.5} stroke="#D23A1E" strokeWidth={1.25} />
          </g>
        ))}
      </svg>
    </div>
  );
}
