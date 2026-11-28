"use client";
import { useMemo, useState } from "react";
import type { Alert, Stop } from "@/data/sim";
import { monthLabel, SIGNAL_LABEL } from "@/data/sim";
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
  const H = phone ? 136 : 176;
  const axis = phone ? 72 : 104;
  const padL = 132, padR = 20;
  const [tip, setTip] = useState<{ x: number; y: number; title: string; sub: string; tone: "flow" | "stop" } | null>(null);
  const x = (m: number) => padL + (Math.min(24, Math.max(0, m)) / 24) * (w - padL - padR);
  const maxEv = Math.max(1, ...alerts.map((a) => a.ev));
  const scale = phone ? 0.7 : 1;

  const placed = useMemo(() => {
    const lanes = phone ? [axis - 18, axis - 40, axis - 62] : [axis - 24, axis - 54, axis - 84];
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
    <div className="relative">
    <p className="t-meta mb-2 flex flex-wrap items-center gap-x-6 gap-y-1 text-ink-2" aria-hidden="true">
      <span className="inline-flex items-center gap-2"><svg width="22" height="14"><circle cx="5" cy="7" r="4" fill="#1DBF73" fillOpacity={0.85} stroke="#0E8A57" /><circle cx="15" cy="7" r="6.5" fill="#1DBF73" fillOpacity={0.85} stroke="#0E8A57" /></svg>Tender expected · bigger = more € to win</span>
      <span className="inline-flex items-center gap-2"><svg width="14" height="14"><circle cx="7" cy="7" r="6" fill="url(#hatch-stop)" stroke="#D23A1E" /><line x1="3.5" y1="10.5" x2="10.5" y2="3.5" stroke="#D23A1E" strokeWidth={1.25} /></svg>Fund empty · stop bidding</span>
      <span>Hover a dot for details</span>
    </p>
    <div className="relative">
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
        {!phone && (
          <g fontFamily="var(--font-mono)" fontSize="11" letterSpacing="1.2">
            <text x={0} y={axis - 46} fill="#0E8A57">TENDERS</text>
            <text x={0} y={axis - 32} fill="#0E8A57">COMING ↑</text>
            <text x={0} y={axis + 26} fill="#D23A1E">STOP</text>
            <text x={0} y={axis + 40} fill="#D23A1E">BIDDING ↓</text>
          </g>
        )}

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
              onMouseEnter={() => { onHover(a.id); setTip({ x: cx, y: cy - r - 8, title: `${a.buyer} · ${a.category}`, sub: `${eur(a.ev)} to win · in ~${a.lead} mo · ${Math.round(a.pTender * 100)}% chance · ${SIGNAL_LABEL[a.signals[0]]}`, tone: "flow" }); }}
              onMouseLeave={() => { onHover(null); setTip(null); }}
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
          <g key={s.id} className="dot-drop cursor-help" style={{ animationDelay: `${(placed.length + i) * 30}ms` }}
            onMouseEnter={() => setTip({ x: cx, y: cy - 12, title: `${s.buyer} · ${s.category}`, sub: `⊘ ${s.reason} · expected loss ${eur(s.ev)} if you bid`, tone: "stop" })}
            onMouseLeave={() => setTip(null)}>
            <circle cx={cx} cy={cy} r={11} fill="transparent" />
            <circle cx={cx} cy={cy} r={6} fill="url(#hatch-stop)" stroke="#D23A1E" strokeWidth={1} />
            <line x1={cx - 3.5} y1={cy + 3.5} x2={cx + 3.5} y2={cy - 3.5} stroke="#D23A1E" strokeWidth={1.25} />
          </g>
        ))}
      </svg>
    </div>
    {tip && (
      <div className="tip-in pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-full border border-ink bg-paper px-3 py-2 whitespace-nowrap" style={{ left: Math.min(Math.max(tip.x, 180), w - 180), top: tip.y }}>
        <p className="text-[13px] font-medium">{tip.title}</p>
        <p className={`mono mt-0.5 text-[12px] ${tip.tone === "stop" ? "text-stop" : "text-flow"}`}>{tip.sub}</p>
      </div>
    )}
    </div>
    </div>
  );
}
