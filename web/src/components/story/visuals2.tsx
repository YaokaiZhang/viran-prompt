"use client";
import type { ReactNode } from "react";
import { Stage, T, C, usePhone } from "./Stage";
import { seg, sm, lerp, easeInOut, easeOut } from "@/lib/motion";
import { useLoopClock, useReducedMotion } from "@/lib/hooks";
import type { Clock } from "./Chapter";
import backtest from "@/data/backtest.json";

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

/* ------------------------------------------------------------------ 08 · proof: lock, replay, score (empty until measured) */
export function ProofLoop({ clock, hash, frozen }: { clock: Clock; hash: string; frozen: string }) {
  const ph = usePhone();
  const t = useT(clock, 12.4, 10.5);
  const fade = 1 - seg(t, 11.6, 12.3);
  const H = backtest.headline;
  const dd = H.drawdown_pct as number | null, bl = H.baseline_pct as number | null;
  const n = backtest.forecasts_frozen;
  const G = ph
    ? { sheet: { x: 16, y: 24, w: 120, h: 150 }, seal: { x: 290, y: 100, r: 70 }, hashY: 204, wait: { y: 250, x0: 16, x1: 384 }, slot: { x: 16, y: 290, w: 368, h: 250 } }
    : { sheet: { x: 40, y: 40, w: 170, h: 214 }, seal: { x: 400, y: 150, r: 92 }, hashY: 292, wait: { y: 346, x0: 40, x1: 760 }, slot: { x: 40, y: 392, w: 720, h: 236 } };
  const S = G.sheet, W = G.wait, L = G.slot;
  const write = seg(t, 0.2, 1.6);
  const chars = Math.floor(24 * seg(t, 0.9, 2.2));
  const stamp = easeOut(seg(t, 2.2, 2.7));
  const waitIn = sm(seg(t, 2.9, 3.3));
  const slot = easeOut(seg(t, 3.4, 4.0));
  const bars = [
    { label: "DRAWDOWN", v: dd, strong: true },
    { label: "NAIVE GUESS · SAME AS LAST YEAR", v: bl, strong: false },
  ];
  const trackX = L.x + 20, trackW = L.w - 40 - (ph ? 70 : 110);
  return (
    <Stage label={`${n} forecasts are locked with a digital fingerprint, then replayed on past tenders. Measure: share of tenders flagged at least ${H.min_lead_months} months early, against a naive guess. ${dd == null ? "Results are not in yet." : ""}`}>
      <g opacity={fade}>
        {/* 1 · the forecast file */}
        <rect x={S.x} y={S.y} width={S.w} height={S.h} fill="#fff" stroke={C.ink} strokeWidth={1.2} />
        <rect x={S.x} y={S.y} width={S.w} height={S.h * 0.14} fill={C.ink} />
        <rect x={S.x + 10} y={S.y + S.h * 0.04} width={S.h * 0.06} height={S.h * 0.06} fill={C.flowB} />
        <T x={S.x + 14 + S.h * 0.06} y={S.y + S.h * 0.095} size={ph ? 10 : 12} weight={500} fill="#fff">{`${n} FORECASTS`}</T>
        {Array.from({ length: 8 }, (_, i) => {
          const k = seg(write, i / 8, (i + 1) / 8);
          const wv = [0.86, 0.6, 0.78, 0.5, 0.82, 0.66, 0.44, 0.74][i];
          const y = S.y + S.h * 0.24 + i * (S.h * 0.68) / 8;
          return <line key={i} x1={S.x + 12} x2={r2(S.x + 12 + (S.w - 24) * wv * k)} y1={r2(y)} y2={r2(y)} stroke={i % 3 === 0 ? C.ink : C.ghost} strokeWidth={1.2} />;
        })}
        <T x={S.x} y={G.hashY} size={ph ? 10 : 12} fill={C.ink2}>{"DIGITAL FINGERPRINT "}<tspan fill={C.ink}>{hash.slice(0, ph ? Math.min(chars, 10) : chars) + (chars < 24 ? "▍" : "…")}</tspan></T>
        {/* 2 · the lock */}
        {stamp > 0 && (
          <g transform={`translate(${G.seal.x} ${G.seal.y}) rotate(-6) scale(${r2(lerp(1.12, 1, stamp))})`} opacity={stamp}>
            <circle r={G.seal.r} fill="#fff" stroke={C.ink} strokeWidth={1.6} />
            <circle r={G.seal.r - 9} fill="none" stroke={C.ink} strokeWidth={0.8} strokeDasharray="2 4" />
            <path d={`M-10 ${ph ? -26 : -36} h20 v15 h-20 z M-6 ${ph ? -26 : -36} v-6 a6 6 0 0 1 12 0 v6`} fill="none" stroke={C.ink} strokeWidth={1.4} />
            <T x={0} y={ph ? 8 : 12} textAnchor="middle" weight={500} mono={false} size={ph ? 16 : 24} track={false}>LOCKED</T>
            <T x={0} y={ph ? 28 : 36} textAnchor="middle" size={ph ? 9 : 11}>{frozen}</T>
          </g>
        )}
        {/* 3 · next step: replay on past tenders (no fake progress) */}
        <g opacity={waitIn}>
          <T x={W.x0} y={W.y - 14} size={11} fill={C.ink2}>{ph ? "NEXT · REPLAY ON PAST TENDERS" : "NEXT · REPLAY ON VIRAN'S 12,850 PAST TENDERS, OUTCOMES HIDDEN"}</T>
          <line x1={W.x0} x2={W.x1} y1={W.y} y2={W.y} stroke={C.ghost} strokeWidth={4} strokeDasharray="2 3" />
        </g>
        {/* 4 · what will be scored: deliberate empty slots until the backtest fills them */}
        <g opacity={slot}>
          <rect x={L.x} y={L.y} width={L.w} height={L.h} fill="#fff" stroke={C.ink} strokeWidth={1.2} />
          <T x={L.x + 20} y={L.y + 34} size={ph ? 12 : 15} weight={500} mono={false} track={false}>{`Share of tenders flagged ≥ ${H.min_lead_months} months before publication`}</T>
          <T x={L.x + 20} y={L.y + 58} size={11} fill={C.ink2}>{dd == null ? "RESULT NOT IN YET · NO NUMBER UNTIL IT IS MEASURED" : "RESULT"}</T>
          <T x={L.x + 20} y={L.y + L.h - 20} size={10.5} fill={C.ink2} opacity={1}>{ph ? "HOW: SAME METHOD, OUTCOMES HIDDEN" : "HOW: SAME METHOD ON PAST TENDERS, OUTCOMES HIDDEN · WHEN: RIGHT AFTER THE REPLAY"}</T>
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
