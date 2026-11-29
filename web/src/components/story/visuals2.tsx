"use client";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Stage, T, C, usePhone } from "./Stage";
import { seg, sm, lerp, easeInOut, easeOut, eur } from "@/lib/motion";
import type { Case, Evidence, Stop } from "@/data/real";
import { fmtDate, fmtWindow, fmtWindowShort, shortReason, sourceName, type Scored } from "@/lib/real";
import { useLoopClock, useReducedMotion } from "@/lib/hooks";
import type { Clock } from "./Chapter";

const r2 = (v: number) => Math.round(v * 100) / 100;

/** Loop time for an SVG visual: `loop` seconds, frozen at `still` when not playing. */
export function useT(c: Clock, loop: number, still: number) {
  const reduced = useReducedMotion();
  const t = useLoopClock(c.active && !reduced, c.t0, still);
  if (reduced || !c.active) return still;
  return t % loop;
}

/** Drives an older p-based visual (0..1) from time: plays over `dur`, holds, loops. */
export function Timed({ clock, dur, hold = 2.5, render }: { clock: Clock; dur: number; hold?: number; render: (p: number) => ReactNode }) {
  const t = useT(clock, dur + hold, dur + hold * 0.5);
  return <>{render(Math.min(1, t / dur))}</>;
}

/* ------------------------------------------------------------------ 05 · election timeline */
const backOut = (t: number) => { const c1 = 1.4, c3 = c1 + 1; return t <= 0 ? 0 : t >= 1 ? 1 : 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2; };
const PHASES = [
  { from: 3, to: 6, h: 0.42, label: ["STUDIES & ADVISERS", "+3–6 MO"], green: false, sheets: 2 },
  { from: 10.5, to: 14.5, h: 1, label: ["MULTI-YEAR INVESTMENT PLAN", "+12 MO"], green: true, sheets: 4 },
];
export function ElectionClock({ clock }: { clock: Clock }) {
  const ph = usePhone();
  const t = useT(clock, 11.6, 9.4);
  const G = ph ? { x0: 24, x1: 384, axis: 400, hMax: 170, sw: 13, sh: 17, fs: 0.85 } : { x0: 70, x1: 750, axis: 450, hMax: 230, sw: 18, sh: 24, fs: 1 };
  const M = 18;
  const x = (m: number) => G.x0 + (m / M) * (G.x1 - G.x0);
  const fade = 1 - seg(t, 10.7, 11.4);
  const head = M * easeInOut(seg(t, 1.3, 8.3));
  const ballot = (i: number) => easeOut(seg(t, 0.15 + i * 0.4, 0.75 + i * 0.4));
  return (
    <Stage label="After the 15 and 22 March 2026 vote, a new council first buys studies and advisers (3 to 6 months later), then tenders its multi-year investment plan (about 12 months later).">
      <g opacity={fade}>
        {/* axis + months */}
        <line x1={G.x0} x2={G.x1} y1={G.axis} y2={G.axis} stroke={C.line} strokeWidth={2} />
        <line x1={G.x0} x2={r2(x(head))} y1={G.axis} y2={G.axis} stroke={C.ink} strokeWidth={2} />
        {Array.from({ length: M + 1 }, (_, m) => (
          <line key={m} x1={r2(x(m))} x2={r2(x(m))} y1={G.axis} y2={G.axis + (m % 6 === 0 ? 12 : 6)} stroke={m <= head ? C.ink : C.ghost} strokeWidth={1} />
        ))}
        {[6, 12, 18].map((m) => <T key={m} x={r2(x(m))} y={G.axis + 32} textAnchor="middle" fill={C.ink2} size={11}>+{m} MO</T>)}
        <T x={G.x0} y={G.axis + 32} fill={C.ink2} size={11}>MAR 2026</T>

        {/* the vote */}
        <line x1={G.x0} x2={G.x0} y1={G.axis - (ph ? 250 : 300)} y2={G.axis} stroke={C.ink} strokeWidth={2} />
        {[0, 1].map((i) => {
          const k = ballot(i);
          const bx = G.x0 + 14 + i * (ph ? 26 : 32);
          return (
            <g key={i} transform={`translate(${bx} ${r2(lerp(G.axis - (ph ? 300 : 360), G.axis - (ph ? 22 : 28), k))})`} opacity={k > 0 ? 1 : 0}>
              <rect x={0} y={0} width={ph ? 20 : 24} height={ph ? 22 : 28} fill="#fff" stroke={C.ink} strokeWidth={1.2} />
              <path d={ph ? "M5 11 l4 5 l7 -9" : "M6 14 l5 6 l8 -11"} fill="none" stroke={C.flow} strokeWidth={2} />
            </g>
          );
        })}
        <T x={G.x0 + 10} y={G.axis - (ph ? 236 : 284)} weight={500}>{ph ? "VOTE 15 & 22 MAR" : "VOTE · 15 & 22 MAR 2026"}</T>

        {/* what the new council buys, in order */}
        {PHASES.map((P, pi) => {
          const k = backOut(seg(head, P.from - 0.4, P.from + 1.4));
          const w = x(P.to) - x(P.from);
          const h = G.hMax * P.h * Math.max(0, k);
          const col = P.green ? C.flow : C.ink;
          return (
            <g key={pi} opacity={k > 0 ? 1 : 0}>
              <rect x={r2(x(P.from) + 5)} y={r2(G.axis - h + 5)} width={r2(w)} height={r2(h)} fill="#000" opacity={0.05} />
              <rect x={r2(x(P.from))} y={r2(G.axis - h)} width={r2(w)} height={r2(h)} fill={P.green ? C.flowW : C.wash} stroke={col} strokeWidth={1.4} />
              <line x1={r2(x(P.from))} x2={r2(x(P.to))} y1={r2(G.axis - h)} y2={r2(G.axis - h)} stroke={col} strokeWidth={3} />
              {Array.from({ length: P.sheets }, (_, si) => {
                const sk = easeOut(seg(head, P.from + 0.8 + si * 0.45, P.from + 1.4 + si * 0.45));
                if (sk <= 0) return null;
                const sx = x(P.from) + (w / (P.sheets + 1)) * (si + 1) - G.sw / 2;
                const sy = G.axis - h + (ph ? 14 : 20) + (1 - sk) * 12;
                return (
                  <g key={si} transform={`translate(${r2(sx)} ${r2(sy)})`} opacity={sk}>
                    <rect width={G.sw} height={G.sh} fill="#fff" stroke={col} strokeWidth={1.2} />
                    <rect width={G.sw} height={G.sh * 0.22} fill={col} />
                    <line x1={3} x2={G.sw - 3} y1={G.sh * 0.5} y2={G.sh * 0.5} stroke={col} strokeWidth={1} />
                    <line x1={3} x2={G.sw - 5} y1={G.sh * 0.7} y2={G.sh * 0.7} stroke={col} strokeWidth={1} />
                  </g>
                );
              })}
              <g opacity={sm(seg(k, 0.6, 1))}>
                <T x={r2(P.green && ph ? x(P.to) : x(P.from))} y={r2(G.axis - h - (ph ? 30 : 34))} textAnchor={P.green && ph ? "end" : "start"} weight={500} fill={col}>{ph ? (P.green ? "INVESTMENT PLAN" : "STUDIES") : P.label[0]}</T>
                <T x={r2(P.green && ph ? x(P.to) : x(P.from))} y={r2(G.axis - h - (ph ? 12 : 14))} textAnchor={P.green && ph ? "end" : "start"} fill={col}>{P.label[1]}</T>
              </g>
            </g>
          );
        })}
        {/* playhead */}
        <circle cx={r2(x(head))} cy={G.axis} r={9 + 4 * Math.sin(t * 5)} fill={C.flowB} opacity={0.18} />
        <circle cx={r2(x(head))} cy={G.axis} r={5} fill={C.ink} />
      </g>
    </Stage>
  );
}

/* ================================================================== new pitch visuals (real numbers) */
const W = (ph: boolean) => (ph ? { x0: 16, x1: 384 } : { x0: 40, x1: 760 });
const fmtPct = (v: number, d = 0) => `${(v * 100).toFixed(d)}%`;

/* ------------------------------------------------------------------ generic horizontal bar rows (real numbers) */
type Bar = { label: string; v: number; tone: "flow" | "ink" | "mute"; text: string; dashed?: boolean };
function Bars({ t, bars, max, y0, rowH, labelW, ph, start = 0.6 }: { t: number; bars: Bar[]; max: number; y0: number; rowH: number; labelW: number; ph: boolean; start?: number }) {
  const { x0, x1 } = W(ph);
  const bx = ph ? x0 : x0 + labelW;
  const bw = (ph ? x1 - x0 - 60 : x1 - bx - 70);
  return (
    <>
      {bars.map((b, i) => {
        const k = easeInOut(seg(t, start + i * 0.45, start + i * 0.45 + 1.2));
        const y = y0 + i * rowH;
        const col = b.tone === "flow" ? C.flow : b.tone === "ink" ? C.ink : C.mute;
        const w = Math.max(2, (b.v / max) * bw * k);
        return (
          <g key={i}>
            <T x={x0} y={ph ? y - 8 : y + 17} size={ph ? 10 : 12} mono={false} track={false} fill={b.tone === "mute" ? C.ink2 : C.ink}>{b.label}</T>
            <rect x={bx} y={y} width={r2(w)} height={26} fill={b.tone === "flow" ? C.flowW : b.tone === "ink" ? C.wash : "#fff"} stroke={col} strokeWidth={1.2} strokeDasharray={b.dashed ? "4 3" : undefined} />
            <T x={r2(bx + w + 10)} y={y + 18} size={ph ? 12 : 14} weight={500} fill={col} opacity={k}>{b.text}</T>
          </g>
        );
      })}
    </>
  );
}

/* ------------------------------------------------------------------ 04 · (a) the money cycle: EU-funded share of TED calls (eu_cycle.json) */
type Q = { q: string; share: number | null; partial?: true };
export function MoneyShare({ clock, quarters, chips, partialLabel }: { clock: Clock; quarters: Q[]; chips: { k: string; v: string }[]; partialLabel?: string }) {
  const ph = usePhone();
  const t = useT(clock, 10, 8);
  const fade = 1 - seg(t, 9.3, 9.9);
  const { x0, x1 } = W(ph);
  const top = ph ? 90 : 110, base = ph ? 360 : 430;
  const qs = quarters.filter((q) => q.share != null);
  const max = 0.18;
  const bw = (x1 - x0) / quarters.length;
  const peak = qs.reduce((a, b) => ((b.share ?? 0) > (a.share ?? 0) ? b : a), qs[0]);
  const k = easeInOut(seg(t, 0.4, 3.4));
  const y = (s: number) => base - (s / max) * (base - top);
  return (
    <Stage label={`EU-funded share of all calls for tenders on TED per quarter, ${quarters[0]?.q} to ${quarters[quarters.length - 1]?.q}. Peak ${fmtPct(peak.share ?? 0, 1)} in ${peak.q}. ${chips.map((c) => `${c.k}: ${c.v}`).join(". ")}.`}>
      <g opacity={fade}>
        <T x={x0} y={ph ? 34 : 44} size={ph ? 12 : 15} weight={500} mono={false} track={false}>{ph ? "EU-funded share of TED calls" : "Share of all TED calls for tenders paid with EU funds, per quarter"}</T>
        <T x={x0} y={ph ? 58 : 70} size={11} fill={C.ink2}>REAL · TED 2019–2026 · ALL EU COUNTRIES</T>
        {[0.05, 0.1, 0.15].map((g) => (
          <g key={g}>
            <line x1={x0} x2={x1} y1={r2(y(g))} y2={r2(y(g))} stroke={C.line} />
            <T x={x0 - 6} y={r2(y(g) + 4)} textAnchor="end" size={10} fill={C.mute}>{fmtPct(g)}</T>
          </g>
        ))}
        <line x1={x0} x2={x1} y1={base} y2={base} stroke={C.ink} />
        {quarters.map((q, i) => {
          if (q.share == null) return null;
          const shown = i / quarters.length <= k;
          const h = shown ? base - y(q.share) : 0;
          const isPeak = q.q === peak.q;
          const col = isPeak ? C.flow : q.q >= "2026" ? C.ink : C.mute;
          return (
            <g key={q.q}>
              <rect x={r2(x0 + i * bw + 1)} y={r2(base - h)} width={r2(Math.max(1, bw - 2))} height={r2(h)} fill={isPeak ? C.flow : q.partial ? "#fff" : q.q >= "2026" ? C.ink2 : C.ghost} stroke={q.partial ? col : "none"} strokeDasharray={q.partial ? "3 2" : undefined} />
              {q.q.endsWith("Q1") && <T x={r2(x0 + i * bw)} y={base + 18} size={10} fill={C.ink2}>{ph ? `'${q.q.slice(2, 4)}` : q.q.slice(0, 4)}</T>}
            </g>
          );
        })}
        <g opacity={easeOut(seg(t, 3.4, 4.1))}>
          {(() => {
            const i = quarters.findIndex((q) => q.q === peak.q);
            const px = x0 + i * bw + bw / 2;
            return (
              <>
                <line x1={r2(px)} x2={r2(px)} y1={r2(y(peak.share ?? 0) - 6)} y2={r2(y(peak.share ?? 0) - 30)} stroke={C.flow} />
                <T x={r2(px)} y={r2(y(peak.share ?? 0) - 38)} textAnchor="end" size={12} weight={500} fill={C.flow}>{`PEAK ${fmtPct(peak.share ?? 0, 1)} · ${peak.q}`}</T>
              </>
            );
          })()}
        </g>
        {!ph && (
          <g opacity={easeOut(seg(t, 3.4, 4.1))}>
            <rect x={x0} y={base + 34} width={12} height={12} fill={C.ghost} />
            <T x={x0 + 18} y={base + 44} size={10} fill={C.ink2}>2019–2025</T>
            <rect x={x0 + 112} y={base + 34} width={12} height={12} fill={C.ink2} />
            <T x={x0 + 130} y={base + 44} size={10} fill={C.ink2}>2026</T>
            {partialLabel && <>
              <rect x={x0 + 186} y={base + 34} width={12} height={12} fill="#fff" stroke={C.ink} strokeDasharray="3 2" />
              <T x={x0 + 204} y={base + 44} size={10} fill={C.ink2}>{`${partialLabel} · INCOMPLETE QUARTER`}</T>
            </>}
          </g>
        )}
        {chips.map((c, i) => {
          const cw = ph ? 368 : 340, cx = ph ? x0 : x0 + i * (cw + 12), cy = ph ? base + 36 + i * 44 : base + 68;
          return (
            <g key={i} opacity={easeOut(seg(t, 4.4 + i * 0.4, 5.0 + i * 0.4))}>
              <rect x={cx} y={cy} width={cw} height={ph ? 38 : 76} fill={C.wash} stroke={C.ink} strokeWidth={1} />
              <T x={cx + 12} y={cy + (ph ? 25 : 34)} size={ph ? 14 : 24} weight={500} mono={false} track={false}>{c.v}</T>
              <T x={cx + (ph ? 80 : 12)} y={cy + (ph ? 24 : 58)} size={10} fill={C.ink2}>{c.k}</T>
            </g>
          );
        })}
      </g>
    </Stage>
  );
}

/* ------------------------------------------------------------------ 05 · (b) the grant names the project, the tender follows */
export function GrantLag({ clock, bars, foot }: { clock: Clock; bars: Bar[]; foot: string[] }) {
  const ph = usePhone();
  const t = useT(clock, 9.5, 7.5);
  const fade = 1 - seg(t, 8.8, 9.4);
  const { x0, x1 } = W(ph);
  return (
    <Stage label={`Polish government grants 2021-23: share of funded projects with a matching tender on the national portal. ${bars.map((b) => `${b.label}: ${b.text}`).join(". ")}. ${foot.join(". ")}.`}>
      <g opacity={fade}>
        <T x={x0} y={ph ? 34 : 44} size={ph ? 12 : 15} weight={500} mono={false} track={false}>{ph ? "Funded projects with a matching tender" : "Funded projects that got a matching tender on the national portal"}</T>
        <T x={x0} y={ph ? 58 : 70} size={11} fill={C.ink2}>{ph ? "REAL · PL GRANTS 2021–23 · BZP" : "REAL · POLISH GOVERNMENT GRANTS 2021–23 (POLSKI ŁAD) · BZP PORTAL"}</T>
        <Bars t={t} bars={bars} max={1} y0={ph ? 110 : 120} rowH={ph ? 58 : 62} labelW={230} ph={ph} />
        <g opacity={easeOut(seg(t, 4.2, 4.9))}>
          <line x1={x0} x2={x1} y1={ph ? 450 : 470} y2={ph ? 450 : 470} stroke={C.ink} />
          {foot.map((f, i) => <T key={i} x={x0} y={(ph ? 474 : 496) + i * 22} size={11} fill={i === 0 ? C.flow : C.ink2} weight={i === 0 ? 500 : 400}>{f}</T>)}
        </g>
      </g>
    </Stage>
  );
}

/* ================================================================== stand-out visuals (real data only) */
const ease = (t: number, a: number, b: number) => easeOut(seg(t, a, b));
const pc0 = (v: number) => `${Math.round(v * 100)}%`;
const M2 = (v: number) => (v >= 1e6 ? `${(v / 1e6).toFixed(2)}M` : `${Math.round(v / 1e3)}k`);

/* ------------------------------------------------------------------ 02 · the record: one square = the whole provided dataset */
export type RecordPart = { label: string; n: number; fill: string; opacity?: number };
export function RecordScale({ clock, dataset, parts, share }: { clock: Clock; dataset: number; parts: RecordPart[]; share: number }) {
  const t = useT(clock, 10, 8);
  const fade = 1 - seg(t, 9.3, 9.9);
  const sq = 38, gap = 8, cols = 10, gx0 = 300, gy0 = 120;
  // each source starts on a new square; its last square is filled by the remaining fraction
  const cells: { fill: string; opacity: number; frac: number }[] = [];
  parts.forEach((p) => {
    const k = p.n / dataset;
    for (let i = 0; i < Math.max(1, Math.round(k)); i++) cells.push({ fill: p.fill, opacity: p.opacity ?? 1, frac: 1 });
  });
  const shown = Math.floor(cells.length * easeInOut(seg(t, 1.4, 5)));
  const added = parts.reduce((s, p) => s + p.n, 0);
  const ratio = Math.round(added / dataset);
  const kDs = ease(t, 0.3, 1.1);
  return (
    <Stage label={`One square is the whole provided dataset, ${dataset.toLocaleString("en")} notices. We added ${parts.map((p) => `${p.label} ${M2(p.n)}`).join(", ")}: ${ratio} times the dataset.`}>
      <g opacity={fade}>
        <T x={40} y={44} size={15} weight={500} mono={false} track={false}>One square = the whole provided dataset (rounded to whole squares)</T>
        <T x={40} y={70} size={11} fill={C.ink2}>REAL · NOTICE COUNTS · THE DATASET&apos;S OWN BUYERS</T>
        <g opacity={kDs}>
          <rect x={40} y={gy0} width={sq} height={sq} fill={C.ink} />
          <T x={40} y={gy0 + 70} size={12} weight={500}>THE DATASET</T>
          <T x={40} y={gy0 + 92} size={12}>{`${dataset.toLocaleString("en")} NOTICES`}</T>
          <T x={40} y={gy0 + 114} size={11} fill={C.ink2}>{`≈${(share * 100).toFixed(1)}% OF ITS BUYERS' CALLS`}</T>
        </g>
        {cells.map((c, i) => {
          const x = gx0 + (i % cols) * (sq + gap), y = gy0 + Math.floor(i / cols) * (sq + gap);
          const on = i < shown;
          return (
            <g key={i}>
              <rect x={x} y={y} width={sq} height={sq} fill={on ? c.fill : C.wash} opacity={on ? c.opacity : 1} />
            </g>
          );
        })}
        <g opacity={ease(t, 5, 5.8)}>
          <text x={40} y={470} fontFamily="var(--font-display)" fontWeight={500} fontSize={112} letterSpacing={-5} fill={C.flow}>{`${ratio}×`}</text>
          <T x={44} y={500} size={12} weight={500} fill={C.flow}>THE DATA WE SCORE ON</T>
        </g>
        {parts.map((p, i) => (
          <g key={p.label} opacity={ease(t, 1.6 + i * 1.1, 2.2 + i * 1.1)}>
            <rect x={gx0} y={536 + i * 26} width={14} height={14} fill={p.fill} opacity={p.opacity ?? 1} />
            <T x={gx0 + 24} y={548 + i * 26} size={12} weight={500}>{M2(p.n)}</T>
            <T x={gx0 + 84} y={548 + i * 26} size={12} fill={C.ink2}>{p.label.toUpperCase()}</T>
          </g>
        ))}
      </g>
    </Stage>
  );
}

/* ------------------------------------------------------------------ small info button: opens on hover and click, closes on Escape / click outside */
export function Info({ text, label = "How the test data is chosen", align = "right" }: { text: string; label?: string; align?: "left" | "right" }) {
  const [hover, setHover] = useState(false);
  const [pinned, setPinned] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  const id = useId();
  const open = hover || pinned;
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { setPinned(false); setHover(false); } };
    const down = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) { setPinned(false); setHover(false); } };
    window.addEventListener("keydown", key);
    document.addEventListener("mousedown", down);
    return () => { window.removeEventListener("keydown", key); document.removeEventListener("mousedown", down); };
  }, [open]);
  return (
    <span ref={ref} className="relative inline-flex align-middle normal-case tracking-normal" onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
      <button type="button" aria-label={label} aria-expanded={open} aria-controls={id} onClick={() => setPinned((v) => !v)}
        className="inline-flex h-5 w-5 items-center justify-center rounded-full border border-ink text-[11px] leading-none font-medium text-ink hover:bg-ink hover:text-paper focus-visible:bg-ink focus-visible:text-paper">i</button>
      {open && (
        <span id={id} role="dialog" aria-label={label}
          className={`tip-in absolute top-full z-50 mt-2 w-[360px] border border-ink bg-paper p-3 text-left font-[family-name:var(--font-body)] text-[13px] leading-snug font-normal text-ink shadow-[4px_4px_0_rgba(0,0,0,0.08)] ${align === "right" ? "right-0" : "left-0"}`}>
          {text.split("\n").map((l, i) => <span key={i} className={`block ${i ? "mt-1.5" : ""}`}>{l}</span>)}
        </span>
      )}
    </span>
  );
}

/* ------------------------------------------------------------------ 03 · the blind test (selected test data, scope.json): the top 100 is easy, ranking the whole list is not + 1 hit, 1 false alarm, 1 miss */
export type MethodBar = { label: string; v: number; ours?: boolean; text?: string };
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const ymLabel = (ym: string) => `${MON[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`;
const addMonths = (ym: string, k: number) => { const i = Number(ym.slice(0, 4)) * 12 + Number(ym.slice(5, 7)) - 1 + k; return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`; };
function BarList({ t, t0, bars, max = 1 }: { t: number; t0: number; bars: MethodBar[]; max?: number }) {
  return (
    <ul className="mt-2">
      {bars.map((b, i) => {
        const k = easeInOut(seg(t, t0 + i * 0.3, t0 + 1.2 + i * 0.3));
        return (
          <li key={b.label} className="grid h-9 grid-cols-[300px_minmax(0,1fr)_64px] items-center gap-4">
            <span className={`truncate text-[15px] ${b.ours ? "font-medium text-ink" : "text-ink-2"}`}>{b.label}</span>
            <span className="relative h-4"><span className="absolute inset-y-0 left-0 block" style={{ width: `${(b.v / max) * 100 * k}%`, background: b.ours ? C.flowB : C.ghost }} /></span>
            <span className={`text-right font-[family-name:var(--font-mono)] text-[15px] font-medium ${b.ours ? "text-flow" : "text-ink-2"}`} style={{ opacity: k }}>{b.text ?? pc0(b.v)}</span>
          </li>
        );
      })}
    </ul>
  );
}
export function BlindTest({ clock, top, rank, cases, counts, info }: {
  clock: Clock; top: MethodBar[]; rank: MethodBar[]; cases: Case[]; counts: string; info: string;
}) {
  const t = useT(clock, 12, 10);
  const fade = 1 - seg(t, 11.3, 11.9);
  const OUT: Record<Case["outcome"], { tag: string; cls: string }> = {
    hit: { tag: "Hit", cls: "border-flow bg-flow text-paper" },
    false_alarm: { tag: "False alarm", cls: "border-stop text-stop" },
    missed: { tag: "Miss", cls: "border-ink text-ink" },
  };
  return (
    <div className="absolute inset-0 flex flex-col justify-center gap-8" style={{ opacity: fade }}>
      <div role="group" aria-label={`Top 100 a month that came true: ${top.map((b) => `${b.label} ${b.text ?? pc0(b.v)}`).join(", ")}.`}>
        <p className="t-meta flex items-center justify-between border-b border-ink pb-2 text-ink-2"><span className="flex items-center gap-2">1 · The top 100 each month · came true <Info text={info} align="left" /></span><span>easy: a busy buyer gets it right</span></p>
        <BarList t={t} t0={0.3} bars={top} />
      </div>
      <div role="group" aria-label={`Ranking of the whole list, every scored pair: ${rank.map((b) => `${b.label} ${b.text ?? b.v}`).join(", ")}.`} style={{ opacity: ease(t, 1.8, 2.4) }}>
        <p className="t-meta flex justify-between border-b border-ink pb-2 text-ink-2"><span className="text-ink">2 · The whole list, every scored pair · how well it is ranked</span><span>score from 0 · 1 = perfect order</span></p>
        <BarList t={t} t0={2.1} bars={rank} max={Math.max(...rank.map((b) => b.v)) / 0.9} />
      </div>
      <div style={{ opacity: ease(t, 4.6, 5.2) }}>
        <p className="t-meta flex justify-between border-b border-ink pb-2 text-ink-2"><span>Real cases · public notice → what happened</span><span>{counts}</span></p>
        <ol>
          {cases.map((c) => {
            const o = OUT[c.outcome];
            const w = c.predicted_window?.from;
            return (
              <li key={c.id} className="grid grid-cols-[104px_minmax(0,1fr)_300px_96px] items-center gap-4 border-b border-line py-2">
                <span className={`t-meta w-fit border px-1.5 py-0.5 whitespace-nowrap ${o.cls}`}>{o.tag}</span>
                <span className="min-w-0">
                  <span className="block truncate text-[14px] font-medium" title={c.buyer}>{c.buyer}</span>
                  <span className="t-meta block truncate text-ink-2"><span className="text-ink">{c.country}</span> · {c.cpv_label}</span>
                </span>
                <span className="font-[family-name:var(--font-mono)] text-[12px] whitespace-nowrap">
                  {c.outcome === "hit" && c.signal && c.tender && <>{fmtDate(c.signal.date)} <span className="text-flow">→ +{c.lead_days} d →</span> <span className="text-flow">{fmtDate(c.tender.date)}</span></>}
                  {c.outcome === "false_alarm" && w && <>said {pc0(c.probability ?? 0)} for {ymLabel(w)} <span className="text-stop">→ no call by {ymLabel(addMonths(w, 3))}</span></>}
                  {c.outcome === "missed" && c.tender && <>said {pc0(c.probability ?? 0)} <span className="text-ink-2">→ call came</span> {fmtDate(c.tender.date)}</>}
                </span>
                <span className="t-meta flex justify-end gap-3 whitespace-nowrap">
                  {c.signal?.url && <a href={c.signal.url} target="_blank" rel="noreferrer" className="underline underline-offset-4 hover:text-ink-2">Signal ↗</a>}
                  {c.tender?.url && <a href={c.tender.url} target="_blank" rel="noreferrer" className="underline underline-offset-4 hover:text-ink-2">Call ↗</a>}
                  {c.outcome === "false_alarm" && <a href={`/ledger/${c.buyer_slug}`} className="underline underline-offset-4 hover:text-ink-2">Buyer ↗</a>}
                </span>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ 06 · every source takes the same test: the verdicts */
export type Verdict = { label: string; metric: string; found: boolean };
export function Verdicts({ clock, rows }: { clock: Clock; rows: Verdict[] }) {
  const t = useT(clock, 10, 8);
  const fade = 1 - seg(t, 9.3, 9.9);
  const groups = [
    { found: true, head: "✓ Found · market level, not in the per-buyer score", rows: rows.filter((r) => r.found) },
    { found: false, head: "✕ No lift · kept out of the score", rows: rows.filter((r) => !r.found) },
  ];
  let n = 0;
  return (
    <div className="absolute inset-0 flex flex-col justify-center gap-10" style={{ opacity: fade }}
      role="img" aria-label={groups.map((g) => `${g.head}: ${g.rows.map((r) => `${r.label} (${r.metric})`).join(", ")}`).join(". ")}>
      {groups.map((g) => (
        <div key={g.head}>
          <p className={`t-meta flex justify-between border-b pb-2 ${g.found ? "border-flow text-flow" : "border-ink text-ink"}`}><span>{g.head}</span><span>{g.rows.length}</span></p>
          <ul>
            {g.rows.map((r) => {
              const s0 = 0.5 + (n++) * 0.55;
              const k = ease(t, s0, s0 + 0.4), test = seg(t, s0 + 0.1, s0 + 0.7), stamp = ease(t, s0 + 0.7, s0 + 0.9);
              return (
                <li key={r.label} className="relative grid h-[60px] grid-cols-[minmax(0,1fr)_auto_112px] items-center gap-6 border-b border-line" style={{ opacity: k }}>
                  <span className={`truncate font-[family-name:var(--font-display)] text-[24px] leading-none font-medium tracking-[-0.02em] ${g.found ? "text-ink" : "text-ink-2"}`}>{r.label}</span>
                  <span className={`font-[family-name:var(--font-mono)] text-[13px] whitespace-nowrap ${g.found ? "text-flow" : "text-ink-2"}`}>{r.metric}</span>
                  <span className={`t-meta justify-self-end border px-2 py-1 ${g.found ? "border-flow bg-flow text-paper" : "border-ink-2 text-ink-2"}`} style={{ opacity: stamp, transform: `scale(${lerp(1.25, 1, stamp)})` }}>{g.found ? "Found" : "No lift"}</span>
                  <span aria-hidden="true" className={`absolute bottom-[-1px] left-0 h-[2px] ${g.found ? "bg-flow" : "bg-ink-2"}`} style={{ width: `${test * 100}%`, opacity: 1 - stamp }} />
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ 07 · every alert shows why: one real alert card */
export type Knob = { threshold: number; precision: number; recall: number; fp: number | null; fn: number | null; tier?: string };
/** The one knob: the alert threshold on p. Higher = fewer false alarms, more misses (model.json tiers + pr_curve). */
function KnobScale({ stops, current, k, reconcile, info }: { stops: Knob[]; current?: string; k: number; reconcile: string; info: string }) {
  return (
    <div className="border border-flow bg-flow-wash px-5 pt-3 pb-3" style={{ opacity: k }} role="group" aria-label={`Alert threshold: ${stops.map((s) => `p ≥ ${s.threshold}: right ${pc0(s.precision)} of the time, catches ${pc0(s.recall)} of calls`).join("; ")}. Raise it for fewer false alarms, lower it for fewer misses.`}>
      <p className="flex items-baseline justify-between"><span className="font-[family-name:var(--font-display)] text-[20px] font-medium tracking-[-0.01em] text-flow">Tune: fewer misses ↔ fewer false alarms</span><span className="t-meta text-ink-2">alert threshold on p</span></p>
      {reconcile && <p className="t-meta mt-1 flex items-center gap-2 normal-case tracking-normal text-ink-2">{reconcile} <Info text={info} align="left" /></p>}
      <div className="relative mt-4 grid border-t-2 border-ink" style={{ gridTemplateColumns: `repeat(${stops.length}, minmax(0, 1fr))` }} aria-hidden="true">
        {stops.map((s) => {
          const on = !!current && s.tier === current;
          return (
            <div key={s.threshold} className="relative pt-3 text-center">
              <span className={`absolute -top-[7px] left-1/2 block h-3 w-3 -translate-x-1/2 rounded-full border-2 ${on ? "border-flow bg-flow" : "border-ink bg-paper"}`} />
              <p className={`font-[family-name:var(--font-mono)] text-[16px] font-medium ${on ? "text-flow" : "text-ink"}`}>p ≥ {s.threshold}{s.tier ? ` · ${s.tier}` : ""}</p>
              <p className="mt-1 text-[14px] text-ink">right {pc0(s.precision)} · catches {pc0(s.recall)} of calls</p>
              {s.fp != null && s.fn != null && <p className="t-meta mt-0.5 normal-case tracking-normal text-ink-2">{s.fp.toLocaleString("en")} false alarms · {s.fn.toLocaleString("en")} misses a month</p>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function AlertWhy({ clock, a, features, evidence, knob, reconcile, info }: { clock: Clock; a: Scored; features: number; evidence: Evidence[]; knob: Knob[]; reconcile: string; info: string }) {
  const t = useT(clock, 10, 8);
  const fade = 1 - seg(t, 9.3, 9.9);
  const rs = a.reasons ?? [];
  const max = Math.max(...rs.map((r) => r.weight), 0.01);
  const chance = a.pWindow >= 0.995 ? ">99%" : pc0(a.pWindow);
  return (
    <div className="absolute inset-0 flex flex-col justify-center gap-4" style={{ opacity: fade }}>
      <p className="t-meta flex justify-between text-ink-2" style={{ opacity: ease(t, 0.1, 0.6) }}>
        <span className="font-[family-name:var(--font-mono)] text-[16px] normal-case tracking-normal text-ink">p = 1 / (1 + e<sup className="text-[12px]">−(b + Σ wᵢ·xᵢ)</sup>)</span>
        <span>One linear score ({features} named weights) → a chance</span>
      </p>
      <article className="border border-ink bg-paper" style={{ opacity: ease(t, 0.3, 1), transform: `translateY(${(1 - ease(t, 0.3, 1)) * 12}px)` }}>
        <header className="flex items-start justify-between gap-6 border-b border-ink px-6 py-4">
          <div className="min-w-0">
            <p className="t-meta text-ink-2">Real alert · {a.country} · {a.cpv_label}</p>
            <h3 className="mt-2 line-clamp-2 font-[family-name:var(--font-display)] text-[28px] leading-[1.02] font-medium tracking-[-0.02em]">{a.buyer}</h3>
          </div>
          <dl className="grid shrink-0 grid-cols-2 gap-6 text-right">
            <div><dt className="t-meta text-ink-2">Window</dt><dd className="mt-1 font-[family-name:var(--font-mono)] text-[14px] whitespace-nowrap">{fmtWindow(a.window)}</dd></div>
            <div><dt className="t-meta text-ink-2">Chance</dt><dd className="mt-1 font-[family-name:var(--font-display)] text-[32px] leading-none font-medium text-flow">{chance}</dd></div>
          </dl>
        </header>
        <div className="px-6 pt-4 pb-2">
          <p className="t-meta text-ink-2">Top 3 reasons · weight = what each adds to the score</p>
          <ol className="mt-2">
            {rs.map((r, i) => {
              const k = easeInOut(seg(t, 1.2 + i * 0.6, 2.2 + i * 0.6));
              return (
                <li key={i} className="grid grid-cols-[20px_minmax(0,1fr)_180px_56px] items-center gap-4 border-b border-line py-2.5 last:border-b-0">
                  <span className="font-[family-name:var(--font-mono)] text-[12px] text-ink-2">{i + 1}</span>
                  <span className="text-[16px] leading-snug">{r.text}</span>
                  <span className="relative h-3"><span className="absolute inset-y-0 left-0 block bg-flow-bright" style={{ width: `${(r.weight / max) * 100 * k}%`, minWidth: 2 }} /></span>
                  <span className="text-right font-[family-name:var(--font-mono)] text-[14px] font-medium text-flow">+{(r.weight * k).toFixed(2)}</span>
                </li>
              );
            })}
          </ol>
        </div>
        <footer className="border-t border-ink px-6 py-4" style={{ opacity: ease(t, 3.4, 4) }}>
          <p className="t-meta text-ink-2">The notices behind it</p>
          <ul className="mt-2 flex flex-col gap-2">
            {evidence.map((e) => (
              <li key={e.notice_ref} className="grid grid-cols-[96px_minmax(0,1fr)_auto] items-baseline gap-4">
                <span className="font-[family-name:var(--font-mono)] text-[12px] text-ink-2">{fmtDate(e.date)}</span>
                <span className="truncate text-[14px]" title={e.what}>{e.what}</span>
                {e.url && <a href={e.url} target="_blank" rel="noreferrer" className="t-meta whitespace-nowrap underline underline-offset-4 hover:text-ink-2">{sourceName(e.notice_ref)} ↗</a>}
              </li>
            ))}
          </ul>
        </footer>
      </article>
      <KnobScale stops={knob} current={a.tier} k={ease(t, 4.2, 4.8)} reconcile={reconcile} info={info} />
    </div>
  );
}

/* ------------------------------------------------------------------ 08 · the real bid book, ranked by expected € */
export function RealBook({ clock, rows, stops, stopCount, margin, bidCost, cap }: { clock: Clock; rows: Scored[]; stops: Stop[]; stopCount: number; margin: number; bidCost: number; cap: number }) {
  const t = useT(clock, 10, 8);
  const fade = 1 - seg(t, 9.3, 9.9);
  const max = Math.max(...rows.map((r) => r.ev ?? 0), 1);
  const terms = ["Chance of the call", "×", "Win chance", "×", `Value (capped at ${eur(cap, 0)})`, "×", `Margin ${Math.round(margin * 100)}%`, "−", `Bid ${eur(bidCost)}`];
  const COLS = "grid-cols-[24px_minmax(0,1fr)_92px_56px_48px_84px_136px]";
  return (
    <div className="absolute inset-0 flex flex-col justify-center gap-6" style={{ opacity: fade }}>
      <div className="flex flex-wrap items-center gap-1.5" aria-label={`Expected € = ${terms.join(" ")}`}>
        {terms.map((x, i) => {
          const k = ease(t, 0.1 + i * 0.08, 0.5 + i * 0.08);
          return x.length === 1
            ? <span key={i} className="font-[family-name:var(--font-mono)] text-[15px] text-ink-2" style={{ opacity: k }}>{x}</span>
            : <span key={i} className="t-meta border border-ink px-2 py-1" style={{ opacity: k }}>{x}</span>;
        })}
        <span className="t-meta ml-1 border border-flow bg-flow px-2 py-1 text-paper" style={{ opacity: ease(t, 0.9, 1.3) }}>= Expected margin</span>
      </div>
      <div>
        <div className={`t-meta grid ${COLS} gap-4 border-b border-ink pb-2 text-ink-2`}>
          <span>#</span><span>Real buyer · what they&apos;ll buy</span><span>Window</span><span className="text-right">Chance</span><span className="text-right">Win</span><span className="text-right">Value</span><span className="text-right">Expected</span>
        </div>
        <ol>
          {rows.map((r, i) => {
            const k = ease(t, 1.3 + i * 0.25, 1.9 + i * 0.25);
            const bar = easeInOut(seg(t, 1.6 + i * 0.25, 2.6 + i * 0.25));
            return (
              <li key={r.id} className={`grid ${COLS} h-[54px] items-center gap-4 border-b border-line`} style={{ opacity: k, transform: `translateY(${(1 - k) * 10}px)` }}>
                <span className="font-[family-name:var(--font-mono)] text-[12px] text-ink-2">{String(i + 1).padStart(2, "0")}</span>
                <span className="min-w-0">
                  <span className="block truncate text-[15px] font-medium" title={r.buyer}>{r.buyer}</span>
                  <span className="t-meta block truncate normal-case tracking-normal text-ink-2"><span className="font-[family-name:var(--font-mono)] text-ink">{r.country}</span> · {r.cpv_label}{r.reasons?.[0] ? ` · ${shortReason(r.reasons[0].text)}` : ""}</span>
                </span>
                <span className="font-[family-name:var(--font-mono)] text-[12px] whitespace-nowrap">{fmtWindowShort(r.window)}</span>
                <span className="text-right font-[family-name:var(--font-mono)] text-[13px]">{r.pWindow >= 0.995 ? ">99%" : pc0(r.pWindow)}</span>
                <span className="text-right font-[family-name:var(--font-mono)] text-[13px]" title={r.bidsKnown ? `${r.bidsUsed} bids last time, + you` : `bids not published: ${r.bidsUsed} assumed, + you`}>{pc0(r.pWin)}</span>
                <span className="text-right font-[family-name:var(--font-mono)] text-[13px] leading-tight">{r.valueUsed != null ? eur(r.valueUsed, 0) : "—"}{r.capped && <span className="block text-[10px] tracking-[1px] text-ink-2 uppercase">capped</span>}</span>
                <span className="flex items-center justify-end gap-3">
                  <span className="relative h-3 w-[56px]"><span className="absolute inset-y-0 right-0 block bg-flow-bright" style={{ width: `${((r.ev ?? 0) / max) * 100 * bar}%` }} /></span>
                  <span className="w-[64px] text-right font-[family-name:var(--font-mono)] text-[15px] font-medium text-flow">{eur(r.ev ?? 0)}</span>
                </span>
              </li>
            );
          })}
        </ol>
        <div style={{ opacity: ease(t, 3.4, 4) }}>
          <p className="t-meta mt-5 flex justify-between border-b border-dashed border-stop pb-2 text-stop"><span>⊘ Don&apos;t bid · a single bidder every time</span><span>{stopCount} places</span></p>
          <ul>
            {stops.map((s) => (
              <li key={s.id} className={`grid ${COLS} h-[50px] items-center gap-4 border-b border-[#F2C9C0] bg-stop-wash`}>
                <span className="pl-1 font-[family-name:var(--font-mono)] text-[13px] text-stop">⊘</span>
                <span className="min-w-0">
                  <span className="block truncate text-[15px] font-medium" title={s.buyer}>{s.buyer}</span>
                  <span className="t-meta block truncate normal-case tracking-normal text-ink-2"><span className="font-[family-name:var(--font-mono)] text-ink">{s.country}</span> · {s.cpv_label}</span>
                </span>
                <span className="col-span-5 pr-1 text-right font-[family-name:var(--font-mono)] text-[12px] text-stop">{s.awards_counted} awards, 1 bidder each</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
