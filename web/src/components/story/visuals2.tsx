"use client";
import type { ReactNode } from "react";
import { Stage, T, C, usePhone } from "./Stage";
import { seg, sm, lerp, easeInOut, easeOut } from "@/lib/motion";
import { useLoopClock, useReducedMotion } from "@/lib/hooks";
import type { Clock } from "./Chapter";
import backtest from "@/data/backtest.json";
import { FACTS } from "@/data/facts";

const r2 = (v: number) => Math.round(v * 100) / 100;

/** Loop time for an SVG visual: `loop` seconds, frozen at `still` when not playing. */
function useT(c: Clock, loop: number, still: number) {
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

/* ------------------------------------------------------------------ 08 · proof: a rolling cut-off, scored month by month (real backtest values) */
const MONTHS = ["DEC", "JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV"];
const FIRST_CUT = 3; // 1 Mar 2026
const STEPS = 6; // cut-offs Mar..Aug, scored months Jun..Nov
const LEAD = 3;

export function ProofLoop({ clock }: { clock: Clock }) {
  const ph = usePhone();
  const t = useT(clock, 12.4, 10.5);
  const fade = 1 - seg(t, 11.6, 12.3);
  const monthly = backtest.monthly as { month: string; cutoff: string; drawdown_precision: number | null; baseline_precision: number | null }[];
  const G = ph
    ? { x0: 16, x1: 384, bar: 96, bh: 24, chart: { y: 250, h: 230 } }
    : { x0: 40, x1: 760, bar: 112, bh: 32, chart: { y: 286, h: 280 } };
  const mw = (G.x1 - G.x0) / 12;
  const mx = (i: number) => G.x0 + i * mw;
  const intro = easeOut(seg(t, 0.1, 0.8));
  // the cut-off steps forward one month at a time
  const stepT = (t - 1.0) / 1.15;
  const step = Math.max(0, Math.min(STEPS - 1, Math.floor(stepT)));
  const within = easeInOut(seg(stepT - step, 0, 0.35));
  const move = stepT >= 0 && step < STEPS - 1 ? easeInOut(seg(stepT - step, 0.65, 1)) : 0;
  const cutPos = FIRST_CUT + (stepT < 0 ? 0 : step + move);
  const k = Math.floor(cutPos + 1e-6);
  const xc = mx(cutPos);
  const scored = Math.min(STEPS - 1, step); // index into monthly
  const xs = mx(k + LEAD);
  const C0 = G.chart, cy0 = C0.y + 56, cy1 = C0.y + C0.h - 64;
  // share of that month's flags that came true, in % with one decimal (same rounding as /proof)
  const pc = (v: number | null) => (v == null ? null : Math.round(v * 1000) / 10);
  const dd = monthly.map((m) => pc(m.drawdown_precision)), bl = monthly.map((m) => pc(m.baseline_precision));
  const measured = dd.some((v) => v != null);
  // y scale: 0 .. a round 5% step above the highest measured value (100% before results exist)
  const top = measured ? Math.ceil((Math.max(...[...dd, ...bl].map((v) => v ?? 0)) * 1.05) / 5) * 5 : 100;
  const yv = (v: number) => cy1 - (cy1 - cy0) * (v / top);
  const xl = mx(FIRST_CUT + LEAD) - 12;
  const line = (vals: (number | null)[]) => vals.map((v, i) => (v == null || i > scored ? null : `${r2(mx(FIRST_CUT + LEAD + i) + mw / 2)},${r2(yv(v))}`)).filter(Boolean).join(" ");
  return (
    <Stage label={`A rolling test. At each cut-off Drawdown only sees data up to that date. Tenders published ${LEAD} months later are scored, then the cut-off moves forward one month and Drawdown re-weights its signals from what it got wrong. Scored months: ${monthly[0].month} to ${monthly[STEPS - 1].month}. ${measured ? `Share of flags that came true each month: Drawdown ${dd.map((v) => v?.toFixed(1)).join("%, ")}%; repeat-buyer guess ${bl.map((v) => v?.toFixed(1)).join("%, ")}%. The last month is partial.` : "Results are not in yet."}`}>
      <g opacity={fade}>
        <g opacity={intro}>
          <T x={G.x0} y={G.bar - 14} size={ph ? 10 : 12} weight={500}>{ph ? "SEEN" : "WHAT DRAWDOWN HAS SEEN"}</T>
          <T x={G.x1} y={G.bar - 14} textAnchor="end" size={ph ? 10 : 12} weight={500} fill={C.ink2}>{ph ? "HIDDEN" : "HIDDEN FROM IT"}</T>
          <rect x={G.x0} y={G.bar} width={r2(xc - G.x0)} height={G.bh} fill={C.ink} />
          <rect x={r2(xc)} y={G.bar} width={r2(G.x1 - xc)} height={G.bh} fill="url(#hatch-wait)" stroke={C.ghost} strokeDasharray="4 3" />
          {MONTHS.map((m, i) => (ph && i % 2 === 1 ? null : (
            <T key={m} x={r2(mx(i) + mw / 2)} y={G.bar + G.bh + 18} textAnchor="middle" size={ph ? 9 : 10.5} fill={C.mute}>{m}</T>
          )))}
          {/* the month being scored, 3 months past the cut-off */}
          {stepT >= 0 && (
            <g opacity={within}>
              <rect x={r2(xs + 2)} y={G.bar + 2} width={r2(mw - 4)} height={G.bh - 4} fill="none" stroke={C.flowB} strokeWidth={2.5} />
              <path d={`M${r2(xc)} ${G.bar + G.bh + 30} H${r2(xs + mw / 2)} V${G.bar + G.bh + 24}`} fill="none" stroke={C.flow} strokeWidth={1.2} strokeDasharray="3 3" />
              <T x={r2((xc + xs + mw / 2) / 2)} y={G.bar + G.bh + 46} textAnchor="middle" size={ph ? 9 : 10.5} fill={C.flow}>{`${LEAD} MONTHS AHEAD`}</T>
            </g>
          )}
          <line x1={r2(xc)} x2={r2(xc)} y1={G.bar - 6} y2={G.bar + G.bh + 30} stroke={C.stop} strokeWidth={2} />
          <T x={r2(xc)} y={G.bar - 44} textAnchor="middle" size={ph ? 10 : 12} weight={500} fill={C.stop}>{`CUT-OFF · ${monthly[Math.min(STEPS - 1, Math.max(0, k - FIRST_CUT))].cutoff.toUpperCase()}`}</T>
        </g>

        {/* the score, month by month: deliberate empty slots until measured */}
        <g opacity={easeOut(seg(t, 0.6, 1.2))}>
          <rect x={G.x0} y={C0.y} width={G.x1 - G.x0} height={C0.h} fill="#fff" stroke={C.ink} strokeWidth={1.2} />
          <T x={G.x0 + 18} y={C0.y + 30} size={ph ? 12 : 15} weight={500} mono={false} track={false}>{ph ? `Flags that came true` : `Each month: share of flags that came true (≥ ${LEAD} months ahead)`}</T>
          <T x={G.x0 + 18} y={C0.y + C0.h - 16} size={10.5} fill={C.ink2}>{ph ? "THEN IT RE-WEIGHTS ITS SIGNALS" : "AFTER EACH MONTH IT RE-WEIGHTS ITS SIGNALS FROM WHAT IT MISSED, THEN THE CUT-OFF MOVES ON"}</T>
          {!measured && !ph && <>
            <T x={G.x0 + 18} y={cy0 + 10} size={11} fill={C.ink2}>RESULTS NOT IN YET</T>
            <T x={G.x0 + 18} y={cy0 + 28} size={10.5} fill={C.mute}>NO NUMBER UNTIL IT IS MEASURED</T>
          </>}
          <T x={xl} y={cy0 + 4} textAnchor="end" size={10} fill={C.mute}>{`${top}%`}</T>
          <T x={xl} y={cy1 + 4} textAnchor="end" size={10} fill={C.mute}>0%</T>
          {measured && dd[0] != null && bl[0] != null && stepT >= 0 && <>
            <T x={xl} y={r2(yv(dd[0]) + 4)} textAnchor="end" size={ph ? 9 : 10.5} weight={500}>{ph ? "DRAWDOWN" : `DRAWDOWN ${dd[0].toFixed(1)}%`}</T>
            <T x={xl} y={r2(yv(bl[0]) + 4)} textAnchor="end" size={ph ? 9 : 10.5} fill={C.ink2}>{ph ? "GUESS" : `REPEAT-BUYER GUESS ${bl[0].toFixed(1)}%`}</T>
          </>}
          {monthly.map((m, i) => {
            const x = mx(FIRST_CUT + LEAD + i);
            const on = stepT >= 0 && i <= scored;
            const empty = m.drawdown_precision == null;
            return (
              <g key={m.month}>
                <rect x={r2(x + 4)} y={cy0} width={r2(mw - 8)} height={cy1 - cy0} fill={empty ? "url(#hatch-wait)" : "none"} stroke={on ? C.ink2 : C.ghost} strokeDasharray="4 3" opacity={on ? 1 : 0.5} />
                <T x={r2(x + mw / 2)} y={cy1 + 16} textAnchor="middle" size={ph ? 9 : 10.5} fill={on ? C.ink : C.mute}>{MONTHS[FIRST_CUT + LEAD + i]}</T>
                {measured && i === STEPS - 1 && <T x={r2(x + mw / 2)} y={cy1 + 29} textAnchor="middle" size={9} fill={C.mute}>PARTIAL</T>}
              </g>
            );
          })}
          {line(bl) && <polyline points={line(bl)} fill="none" stroke={C.ghost} strokeWidth={2} />}
          {line(dd) && <polyline points={line(dd)} fill="none" stroke={C.ink} strokeWidth={2.5} />}
          {[bl, dd].map((vals, j) => vals.map((v, i) => (v == null || stepT < 0 || i > scored ? null : (
            <circle key={`${j}-${i}`} cx={r2(mx(FIRST_CUT + LEAD + i) + mw / 2)} cy={r2(yv(v))} r={j ? 3.5 : 3} fill={j ? C.ink : C.ghost} />
          ))))}
        </g>
      </g>
    </Stage>
  );
}
