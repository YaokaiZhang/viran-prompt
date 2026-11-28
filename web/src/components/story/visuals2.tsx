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

/* ------------------------------------------------------------------ 08 · proof: train before a cut-off, test on the months after (empty until measured) */
const MONTHS = ["DEC", "JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV"];
const CUT = 6; // index of the first hidden month (Jun 2026)

export function ProofLoop({ clock }: { clock: Clock }) {
  const ph = usePhone();
  const t = useT(clock, 12.4, 10.5);
  const fade = 1 - seg(t, 11.6, 12.3);
  const H = backtest.headline;
  const dd = H.drawdown_pct as number | null, bl = H.baseline_pct as number | null;
  const G = ph
    ? { x0: 16, x1: 384, bar: 92, bh: 26, arc: 214, slot: { x: 16, y: 262, w: 368, h: 270 } }
    : { x0: 40, x1: 760, bar: 112, bh: 34, arc: 256, slot: { x: 40, y: 312, w: 720, h: 288 } };
  const mw = (G.x1 - G.x0) / 12;
  const xc = G.x0 + CUT * mw;
  const L = G.slot;
  const seen = easeOut(seg(t, 0.2, 1.4));
  const cut = easeOut(seg(t, 1.4, 1.9));
  const hidden = easeOut(seg(t, 1.9, 2.6));
  const arc = sm(seg(t, 2.6, 3.4));
  const slot = easeOut(seg(t, 3.4, 4.0));
  const bars = [
    { label: "DRAWDOWN", v: dd, strong: true },
    { label: "NAIVE GUESS · SAME AS LAST YEAR", v: bl, strong: false },
  ];
  const trackX = L.x + 20, trackW = L.w - 40 - (ph ? 70 : 110);
  const sx = G.x0 + CUT * mw * 0.55, ex = xc + (G.x1 - xc) * 0.5, top = G.bar + G.bh + 32;
  const arcPath = `M${r2(sx)} ${top} C ${r2(sx)} ${G.arc}, ${r2(ex)} ${G.arc}, ${r2(ex)} ${top + 6}`;
  return (
    <Stage label={`Tested on the past: the model learns only from ${backtest.train.from} to ${backtest.train.to}, forecasts ${backtest.test.from} to ${backtest.test.to}, and is checked against what really happened and against a "same as last year" guess. ${dd == null ? "Results are not in yet." : ""}`}>
      <g opacity={fade}>
        {/* 1 · the months the model may learn from */}
        <T x={G.x0} y={G.bar - 14} size={ph ? 10 : 12} weight={500}>{ph ? "MODEL LEARNS FROM" : `LEARNS FROM · ${backtest.train.from.toUpperCase()} – ${backtest.train.to.toUpperCase()}`}</T>
        <rect x={G.x0} y={G.bar} width={r2(CUT * mw * seen)} height={G.bh} fill={C.ink} />
        {/* 2 · the cut-off */}
        <g opacity={cut}>
          <line x1={xc} x2={xc} y1={r2(G.bar - 6 + 6 * (1 - cut))} y2={G.bar + G.bh + 8} stroke={C.stop} strokeWidth={2} />
          <T x={xc} y={G.bar - 44} textAnchor="middle" size={ph ? 10 : 12} weight={500} fill={C.stop}>{`CUT-OFF · ${backtest.cutoff.toUpperCase()}`}</T>
        </g>
        {/* 3 · the months hidden from it */}
        <g opacity={hidden}>
          <rect x={xc} y={G.bar} width={r2((G.x1 - xc) * hidden)} height={G.bh} fill="url(#hatch-wait)" stroke={C.ghost} strokeDasharray="4 3" />
          <T x={G.x1} y={G.bar - 14} textAnchor="end" size={ph ? 10 : 12} weight={500} fill={C.ink2}>{ph ? "HIDDEN FROM IT" : `HIDDEN FROM IT · ${backtest.test.from.toUpperCase()} – ${backtest.test.to.toUpperCase()}`}</T>
        </g>
        {MONTHS.map((m, i) => (ph && i % 2 === 1 ? null : (
          <T key={m} x={r2(G.x0 + (i + 0.5) * mw)} y={G.bar + G.bh + 20} textAnchor="middle" size={ph ? 9 : 10.5} fill={C.mute} opacity={i < CUT ? seen : hidden}>{m}</T>
        )))}
        {/* 4 · forecast across the cut-off */}
        <g opacity={arc}>
          <path d={arcPath} fill="none" stroke={C.ink} strokeWidth={1.4} pathLength={1} style={{ strokeDasharray: `${r2(arc)} 1` }} />
          <path d={`M${r2(ex - 6)} ${top + 14} L${r2(ex)} ${top + 4} L${r2(ex + 6)} ${top + 14}`} fill="none" stroke={C.ink} strokeWidth={1.4} opacity={seg(arc, 0.9, 1)} />
          <T x={r2((sx + ex) / 2)} y={G.arc + 20} textAnchor="middle" size={ph ? 10 : 11.5} fill={C.ink2}>{ph ? "FORECAST THE HIDDEN MONTHS" : "BOTH FORECAST THE HIDDEN MONTHS, THEN WE CHECK"}</T>
        </g>
        {/* 5 · the score: deliberate empty slots until the backtest fills them */}
        <g opacity={slot}>
          <rect x={L.x} y={L.y} width={L.w} height={L.h} fill="#fff" stroke={C.ink} strokeWidth={1.2} />
          <T x={L.x + 20} y={L.y + 34} size={ph ? 12 : 15} weight={500} mono={false} track={false}>{`Hidden tenders we flagged ≥ ${H.min_lead_months} months ahead`}</T>
          <T x={L.x + 20} y={L.y + 58} size={11} fill={C.ink2}>{dd == null ? "RESULT NOT IN YET · NO NUMBER UNTIL IT IS MEASURED" : "RESULT"}</T>
          <T x={L.x + 20} y={L.y + L.h - 20} size={10.5} fill={C.ink2}>{ph ? `ON VIRAN'S ${FACTS.viran.tenders.toLocaleString("en-US")} TENDERS` : `CHECKED AGAINST THE TENDERS THAT REALLY APPEARED · VIRAN'S ${FACTS.viran.tenders.toLocaleString("en-US")} TENDERS`}</T>
          {bars.map((b, j) => {
            const y = L.y + (ph ? 96 : 92) + j * (ph ? 66 : 60);
            const k = 0.3 + 0.7 * easeOut(seg(t, 3.4 + j * 0.1, 4.2 + j * 0.1));
            return (
              <g key={b.label}>
                <T x={trackX} y={y} size={11} fill={b.strong ? C.ink : C.ink2} weight={b.strong ? 500 : 400}>{b.label}</T>
                {b.v == null ? (
                  <>
                    <rect x={trackX} y={y + 10} width={r2(trackW * k)} height={20} fill="url(#hatch-wait)" stroke={C.ghost} strokeDasharray="4 3" strokeWidth={1} />
                    <T x={L.x + L.w - 20} y={y + 25} textAnchor="end" size={11} fill={C.mute} opacity={k}>AWAITING</T>
                  </>
                ) : (
                  <>
                    <rect x={trackX} y={y + 10} width={r2(trackW * (b.v / 100) * k)} height={20} fill={b.strong ? C.ink : C.ghost} />
                    <T x={L.x + L.w - 20} y={y + 26} textAnchor="end" size={16} weight={500} track={false}>{`${b.v}%`}</T>
                  </>
                )}
              </g>
            );
          })}
        </g>
      </g>
    </Stage>
  );
}
