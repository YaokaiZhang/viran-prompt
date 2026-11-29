"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useReducedMotion } from "@/lib/hooks";
import { Vessel } from "./Vessel";

/** The once-per-screen label. */
export function SimulatedBadge({ className = "" }: { className?: string }) {
  return <span title="Simulated data: an illustration; buyers and numbers are made up." className={`t-meta inline-flex h-6 items-center border border-ink px-2 text-ink ${className}`}>Simulated data</span>;
}

/** Label for screens built from the real dataset. */
export function RealBadge({ className = "" }: { className?: string }) {
  return <span title="Real public notices from Viran's dataset (published up to 26 Nov 2026). Forecasts are Drawdown's." className={`t-meta inline-flex h-6 items-center gap-1.5 border border-flow px-2 text-flow ${className}`}><span aria-hidden="true" className="inline-block size-1.5 rounded-full bg-flow-bright" />Real data</span>;
}

/** Rolling digits (--dur-count). Non-digits are static. Starts from zeros on mount. */
export function Odometer({ value, className = "" }: { value: string; className?: string }) {
  const reduced = useReducedMotion();
  const [shown, setShown] = useState(() => value.replace(/\d/g, "0"));
  useEffect(() => {
    const id = requestAnimationFrame(() => setShown(value));
    return () => cancelAnimationFrame(id);
  }, [value]);
  const v = reduced ? value : shown;
  return (
    <span className={`inline-flex overflow-hidden tabular-nums ${className}`}>
      <span className="sr-only">{value}</span>
      {v.split("").map((ch, i) => {
        if (!/\d/.test(ch)) return <span key={i} aria-hidden="true">{ch}</span>;
        const d = Number(ch);
        return (
          <span key={i} aria-hidden="true" className="relative inline-block h-[1em] overflow-hidden leading-none" style={{ width: "0.62em" }}>
            <span
              className="absolute left-0 top-0 flex flex-col"
              style={{ transform: `translateY(-${d}em)`, transition: reduced ? "none" : `transform var(--dur-count) var(--ease-out) ${i * 30}ms` }}
            >
              {Array.from({ length: 10 }, (_, k) => <span key={k} className="block h-[1em] leading-none">{k}</span>)}
            </span>
          </span>
        );
      })}
    </span>
  );
}

/** 5 pips for a probability. */
export function ProbPips({ p }: { p: number }) {
  const n = Math.round(p * 5);
  return (
    <span className="inline-flex items-center gap-2" role="img" aria-label={`Chance of tender ${Math.round(p * 100)}%`}>
      <span className="inline-flex gap-[3px]" aria-hidden="true">
        {Array.from({ length: 5 }, (_, i) => <span key={i} className={`block h-2.5 w-1.5 ${i < n ? "bg-ink" : "bg-ghost"}`} />)}
      </span>
      <span className="mono text-[13px]" aria-hidden="true">{p >= 0.995 ? ">99%" : `${Math.round(p * 100)}%`}</span>
    </span>
  );
}

/** 80x24 balance line with end dot and a red deadline tick. */
export function Sparkline({ data, deadlineAt, w = 80, h = 24, label }: { data: number[]; deadlineAt?: number; w?: number; h?: number; label?: string }) {
  const max = Math.max(1, ...data);
  const x = (i: number) => 2 + (i / (data.length - 1)) * (w - 6);
  const y = (v: number) => 2 + (1 - v / max) * (h - 4);
  const d = data.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(" ");
  const last = data.length - 1;
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={label ?? "Pot balance trend"} className="shrink-0">
      <path d={d} fill="none" stroke="#0A0A0A" strokeWidth={1} />
      <circle cx={x(last)} cy={y(data[last])} r={2} fill="#0A0A0A" />
      {deadlineAt !== undefined && <line x1={x(deadlineAt)} x2={x(deadlineAt)} y1={h - 7} y2={h} stroke="#D23A1E" strokeWidth={1.5} />}
    </svg>
  );
}

/** 220° arc gauge; value 0..1. Turns stop above 90%. */
export function Gauge({ value, size = 160, label, sub }: { value: number; size?: number; label?: string; sub?: string }) {
  const r = 64, cx = 80, cy = 78, sw = 10;
  const a0 = 160, sweep = 220; // degrees, clockwise from a0 (SVG angles)
  const pt = (deg: number) => [cx + r * Math.cos((deg * Math.PI) / 180), cy + r * Math.sin((deg * Math.PI) / 180)];
  const arc = (from: number, to: number) => {
    const [x1, y1] = pt(from), [x2, y2] = pt(to);
    return `M${x1.toFixed(2)} ${y1.toFixed(2)} A${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
  };
  const v = Math.max(0, Math.min(1, value));
  const hot = v > 0.9;
  const [nx, ny] = pt(a0 + sweep * v);
  return (
    <svg viewBox="0 0 160 130" width={size} role="img" aria-label={label ?? `${Math.round(v * 100)}% used`}>
      <path d={arc(a0, a0 + sweep)} fill="none" stroke="#E4E4E4" strokeWidth={sw} />
      {v > 0.003 && <path d={arc(a0, a0 + sweep * v)} fill="none" stroke={hot ? "#D23A1E" : "#1DBF73"} strokeWidth={sw} />}
      <line x1={cx} y1={cy} x2={nx} y2={ny} stroke="#0A0A0A" strokeWidth={1.25} />
      <circle cx={cx} cy={cy} r={3} fill="#0A0A0A" />
      <text x={cx} y={cy + 34} textAnchor="middle" fontFamily="var(--font-display)" fontWeight={500} fontSize="26" letterSpacing="-0.5" fill={hot ? "#D23A1E" : "#0A0A0A"}>{Math.round(v * 100)}%</text>
      {sub && <text x={cx} y={cy + 49} textAnchor="middle" fontFamily="var(--font-mono)" fontSize="8.5" letterSpacing="1" fill="#3A3A3A">{sub}</text>}
    </svg>
  );
}

/** Ghost vessel + one line + one link. */
export function EmptyState({ line, href, linkLabel, onClick }: { line: string; href?: string; linkLabel: string; onClick?: () => void }) {
  return (
    <div className="flex flex-col items-center gap-4 py-16 text-center">
      <div className="w-[120px]"><Vessel fill={0} state="healthy" n={20} width={120} height={180} /></div>
      <p className="t-h3">{line}</p>
      {href ? (
        <Link href={href} className="t-label underline underline-offset-4">{linkLabel}</Link>
      ) : (
        <button type="button" onClick={onClick} className="tap t-label underline underline-offset-4">{linkLabel}</button>
      )}
    </div>
  );
}
