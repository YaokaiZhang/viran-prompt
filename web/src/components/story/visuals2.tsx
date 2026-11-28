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

/* ------------------------------------------------------------------ 08 · proof: freeze, wait, one headline metric */
export function ProofLoop({ clock, hash, frozen }: { clock: Clock; hash: string; frozen: string }) {
  const ph = usePhone();
  const t = useT(clock, 12.4, 10.5);
  const fade = 1 - seg(t, 11.6, 12.3);
  const H = backtest.headline;
  const dd = H.drawdown_pct as number | null, bl = H.baseline_pct as number | null;
  const pending = dd == null || bl == null;
  const G = ph
    ? { sheet: { x: 16, y: 16, w: 120, h: 150 }, seal: { x: 286, y: 92, r: 64 }, hashY: 192, wait: { y: 232, x0: 16, x1: 384 }, slot: { x: 16, y: 280, w: 368, h: 250 } }
    : { sheet: { x: 40, y: 24, w: 170, h: 214 }, seal: { x: 380, y: 130, r: 100 }, hashY: 268, wait: { y: 318, x0: 40, x1: 760 }, slot: { x: 40, y: 370, w: 720, h: 250 } };
  const S = G.sheet, W = G.wait, L = G.slot;
  const write = seg(t, 0.2, 1.6);
  const chars = Math.floor(32 * seg(t, 0.9, 2.2));
  const stamp = easeOut(seg(t, 2.2, 2.6));
  const wait = seg(t, 2.9, 5.6);
  const slot = easeOut(seg(t, 5.6, 6.4));
  const dash = 2 * (L.w + L.h);
  const big = ph ? 92 : 150;
  return (
    <Stage label={`Forecasts are frozen and hashed, then scored when outcomes arrive. Headline metric: share of tenders flagged at least ${H.min_lead_months} months early, versus same-as-last-time. ${pending ? "Pending backtest." : ""}`}>
      <g opacity={fade}>
        {/* 1 · freeze */}
        <rect x={S.x} y={S.y} width={S.w} height={S.h} fill="#fff" stroke={C.ink} strokeWidth={1.2} />
        <rect x={S.x} y={S.y} width={S.w} height={S.h * 0.14} fill={C.ink} />
        <rect x={S.x + 10} y={S.y + S.h * 0.04} width={S.h * 0.06} height={S.h * 0.06} fill={C.flowB} />
        <T x={S.x + 14 + S.h * 0.06} y={S.y + S.h * 0.095} size={ph ? 10 : 12} weight={500} fill="#fff">FORECAST</T>
        {Array.from({ length: 8 }, (_, i) => {
          const k = seg(write, i / 8, (i + 1) / 8);
          const wv = [0.86, 0.6, 0.78, 0.5, 0.82, 0.66, 0.44, 0.74][i];
          const y = S.y + S.h * 0.24 + i * (S.h * 0.68) / 8;
          return <line key={i} x1={S.x + 12} x2={r2(S.x + 12 + (S.w - 24) * wv * k)} y1={r2(y)} y2={r2(y)} stroke={i % 3 === 0 ? C.ink : C.ghost} strokeWidth={1.2} />;
        })}
        <T x={S.x} y={G.hashY} size={ph ? 10 : 12} track={false} fill={C.ink2}>{"SHA-256 " + hash.slice(0, ph ? Math.min(chars, 16) : chars) + (chars < 32 ? "▍" : "…")}</T>
        {stamp > 0 && (
          <g transform={`translate(${G.seal.x} ${G.seal.y}) rotate(-8) scale(${r2(lerp(1.5, 1, stamp))})`} opacity={stamp}>
            <circle r={G.seal.r} fill="#fff" stroke={C.ink} strokeWidth={1.6} />
            <circle r={G.seal.r - 9} fill="none" stroke={C.ink} strokeWidth={0.8} strokeDasharray="2 4" />
            <path d={`M-9 ${ph ? -22 : -32} h18 v13 h-18 z M-5 ${ph ? -22 : -32} v-5 a5 5 0 0 1 10 0 v5`} fill="none" stroke={C.ink} strokeWidth={1.4} />
            <T x={0} y={ph ? 8 : 12} textAnchor="middle" weight={500} mono={false} size={ph ? 15 : 22} track={false}>FROZEN</T>
            <T x={0} y={ph ? 28 : 36} textAnchor="middle" size={ph ? 9 : 11}>{frozen}</T>
          </g>
        )}
        {/* 2 · wait for outcomes */}
        <g opacity={sm(seg(t, 2.7, 3.0))}>
          <T x={W.x0} y={W.y - 12} size={11} fill={C.ink2}>{wait < 1 ? "WAITING FOR TENDERS TO PUBLISH ···" : "OUTCOMES IN · SCORE"}</T>
          <line x1={W.x0} x2={W.x1} y1={W.y} y2={W.y} stroke={C.line} strokeWidth={4} />
          <line x1={W.x0} x2={r2(W.x0 + (W.x1 - W.x0) * wait)} y1={W.y} y2={W.y} stroke={C.ink} strokeWidth={4} />
        </g>
        {/* 3 · the one number that matters (empty until the backtest fills it) */}
        <g opacity={slot}>
          <rect x={L.x} y={L.y} width={L.w} height={L.h} fill={pending ? "#fff" : C.flowW} stroke={C.ink} strokeWidth={1.2} strokeDasharray={pending ? "6 5" : undefined} strokeDashoffset={r2(dash * (1 - slot))} />
          <text x={L.x + 20} y={L.y + 22 + big * 0.82} fontFamily="var(--font-display)" fontWeight={500} fontSize={big} letterSpacing={-big * 0.04} fill={pending ? C.ghost : C.ink}>{pending ? "__%" : `${dd}%`}</text>
          <T x={L.x + 20 + big * (ph ? 1.65 : 1.7)} y={L.y + 22 + big * 0.42} size={ph ? 11 : 14} weight={500}>OF TENDERS FLAGGED</T>
          <T x={L.x + 20 + big * (ph ? 1.65 : 1.7)} y={L.y + 22 + big * 0.42 + (ph ? 20 : 24)} size={ph ? 11 : 14} weight={500}>{`≥ ${H.min_lead_months} MONTHS EARLY`}</T>
          <T x={L.x + 20} y={L.y + L.h - (ph ? 54 : 30)} size={ph ? 11 : 13} fill={C.ink2}>{`VS ${pending ? "__" : bl}% FOR “SAME AS LAST TIME”`}</T>
          {pending && (
            <g transform={`translate(${L.x + L.w - 16} ${L.y + L.h - (ph ? 22 : 30)})`}>
              <T x={0} y={0} textAnchor="end" size={11} weight={500} fill={C.ink}>PENDING BACKTEST</T>
            </g>
          )}
        </g>
      </g>
    </Stage>
  );
}
