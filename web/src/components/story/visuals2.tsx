"use client";
import type { ReactNode } from "react";
import { Stage, T, C, usePhone } from "./Stage";
import { seg, sm, lerp, easeInOut, easeOut } from "@/lib/motion";
import { useLoopClock, useReducedMotion } from "@/lib/hooks";
import type { Clock } from "./Chapter";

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

/* ------------------------------------------------------------------ 05 · election clock */
const polar = (cx: number, cy: number, r: number, deg: number) => {
  const a = ((deg - 90) * Math.PI) / 180;
  return [cx + Math.cos(a) * r, cy + Math.sin(a) * r] as const;
};
function arcPath(cx: number, cy: number, r: number, a0: number, a1: number) {
  if (a1 <= a0 + 0.01) return "";
  const [x0, y0] = polar(cx, cy, r, a0), [x1, y1] = polar(cx, cy, r, a1);
  return `M${r2(x0)} ${r2(y0)} A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${r2(x1)} ${r2(y1)}`;
}
const A = { a0: 14, a1: 104, b0: 116, b1: 304 };
const SHEETS_A = [44, 80];
const SHEETS_B = [146, 188, 230, 272];
export function ElectionClock({ clock }: { clock: Clock }) {
  const ph = usePhone();
  const t = useT(clock, 11.6, 9.2);
  const G = ph ? { cx: 200, cy: 262, r: 132, sw: [8, 14], box: 0.8 } : { cx: 400, cy: 322, r: 206, sw: [10, 18], box: 1 };
  const fade = 1 - seg(t, 10.6, 11.4);
  const hand = 330 * easeInOut(seg(t, 1.5, 8.6));
  const aEnd = Math.min(A.a1, Math.max(A.a0, hand));
  const bEnd = Math.min(A.b1, Math.max(A.b0, hand));
  const [hx, hy] = polar(G.cx, G.cy, G.r + 26, hand);
  const [hx0, hy0] = polar(G.cx, G.cy, G.r * 0.42, hand);
  const ballot = (i: number) => {
    const k = easeInOut(seg(t, 0.2 + i * 0.5, 0.75 + i * 0.5));
    return k;
  };
  const sheet = (deg: number, green: boolean, key: string) => {
    const k = easeOut(seg(t, 1.5 + (deg / 330) * 7.1, 1.9 + (deg / 330) * 7.1));
    if (k <= 0) return null;
    const [x, y] = polar(G.cx, G.cy, G.r + (ph ? 30 : 40) + 10 * (1 - k), deg);
    const w = ph ? 14 : 18, h = ph ? 18 : 24;
    return (
      <g key={key} transform={`translate(${r2(x)} ${r2(y)}) scale(${r2(k)})`} opacity={k}>
        <rect x={-w / 2} y={-h / 2} width={w} height={h} fill={green ? C.flowW : "#fff"} stroke={green ? C.flow : C.ink} strokeWidth={1.2} />
        <line x1={-w / 2 + 4} x2={w / 2 - 4} y1={-h / 2 + 7} y2={-h / 2 + 7} stroke={green ? C.flow : C.ink} strokeWidth={1} />
        <line x1={-w / 2 + 4} x2={w / 2 - 6} y1={-h / 2 + 12} y2={-h / 2 + 12} stroke={green ? C.flow : C.ink} strokeWidth={1} />
      </g>
    );
  };
  const lab = (deg: number, r: number) => polar(G.cx, G.cy, r, deg);
  const [la, lb] = [lab((A.a0 + A.a1) / 2 + 4, G.r + (ph ? 62 : 84)), lab((A.b0 + A.b1) / 2 + 26, G.r + (ph ? 58 : 80))];
  return (
    <Stage label="After the March 2026 vote, a new council's purchases come in order: studies and advisers first, then the multi-year investment plan.">
      <g opacity={fade}>
        {/* dial */}
        {Array.from({ length: 60 }, (_, i) => {
          const deg = i * 6;
          const [x0, y0] = polar(G.cx, G.cy, G.r - (i % 5 === 0 ? 12 : 6), deg);
          const [x1, y1] = polar(G.cx, G.cy, G.r, deg);
          const passed = deg <= hand;
          return <line key={i} x1={r2(x0)} y1={r2(y0)} x2={r2(x1)} y2={r2(y1)} stroke={passed ? C.ink : C.ghost} strokeWidth={i % 5 === 0 ? 1.4 : 1} />;
        })}
        <circle cx={G.cx} cy={G.cy} r={G.r - (ph ? 26 : 34)} fill="none" stroke={C.line} strokeWidth={1} />
        {/* phases */}
        <path d={arcPath(G.cx, G.cy, G.r - (ph ? 26 : 34), A.a0, aEnd)} fill="none" stroke={C.ink} strokeWidth={G.sw[0]} strokeLinecap="butt" />
        <path d={arcPath(G.cx, G.cy, G.r - (ph ? 26 : 34), A.b0, bEnd)} fill="none" stroke={C.flowB} strokeWidth={G.sw[1]} strokeLinecap="butt" />
        {SHEETS_A.map((d) => sheet(d, false, `a${d}`))}
        {SHEETS_B.map((d) => sheet(d, true, `b${d}`))}
        {/* the hand */}
        <line x1={r2(hx0)} y1={r2(hy0)} x2={r2(hx)} y2={r2(hy)} stroke={C.ink} strokeWidth={1.5} />
        <circle cx={r2(hx)} cy={r2(hy)} r={4} fill={C.ink} />
        {/* vote mark at 12 */}
        <line x1={G.cx} x2={G.cx} y1={G.cy - G.r - 18} y2={G.cy - G.r + 14} stroke={C.ink} strokeWidth={2} />
        {/* ballot box */}
        <g transform={`translate(${G.cx} ${G.cy}) scale(${G.box})`}>
          {[0, 1].map((i) => {
            const k = ballot(i);
            return (
              <g key={i} transform={`translate(${-8 + i * 16} ${r2(lerp(-96, -8, k))})`} opacity={k > 0 ? (k < 1 ? 1 : 0) : 0}>
                <rect x={-12} y={-16} width={24} height={30} fill="#fff" stroke={C.ink} strokeWidth={1.2} />
                <path d="M-6 -1 l4 5 l8 -10" fill="none" stroke={C.flow} strokeWidth={1.8} />
              </g>
            );
          })}
          <rect x={-42} y={-8} width={84} height={58} fill="#fff" stroke={C.ink} strokeWidth={1.5} />
          <line x1={-20} x2={20} y1={-8} y2={-8} stroke="#fff" strokeWidth={3} />
          <line x1={-20} x2={20} y1={-8} y2={-8} stroke={C.ink} strokeWidth={1} strokeDasharray="0" opacity={0.0} />
          <rect x={-22} y={-11} width={44} height={6} fill={C.ink} />
          <T x={0} y={30} textAnchor="middle" size={ph ? 9 : 11} fill={C.ink2}>{ballot(1) >= 1 ? "2 / 2" : ballot(0) >= 1 ? "1 / 2" : "—"}</T>
        </g>
        <T x={G.cx} y={G.cy - G.r - (ph ? 28 : 30)} textAnchor="middle" weight={500}>VOTE · 15 &amp; 22 MAR 2026</T>
        <g opacity={sm(seg(t, 2.6, 3.2))}>
          <T x={ph ? 8 : r2(la[0])} y={ph ? 488 : r2(la[1])} textAnchor="start" weight={500}>STUDIES FIRST</T>
        </g>
        <g opacity={sm(seg(t, 5.2, 5.8))}>
          <T x={ph ? 392 : r2(lb[0])} y={ph ? 488 : r2(lb[1])} textAnchor="end" fill={C.flow} weight={500}>THEN: INVESTMENT PLAN</T>
        </g>
      </g>
    </Stage>
  );
}

/* ------------------------------------------------------------------ 08 · proof: freeze, wait, score */
const HITS = [1, 1, 0, 1, 1, 0, 1, 1, 1, 0];
export function ProofLoop({ clock, hash, frozen }: { clock: Clock; hash: string; frozen: string }) {
  const ph = usePhone();
  const t = useT(clock, 12.4, 10.5);
  const fade = 1 - seg(t, 11.5, 12.3);
  const G = ph
    ? { sheet: { x: 24, y: 24, w: 130, h: 170 }, seal: { x: 250, y: 108, r: 70 }, axis: { y: 300, x0: 24, x1: 376 }, bars: { y: 382, x0: 24, x1: 376, gap: 64 } }
    : { sheet: { x: 70, y: 40, w: 190, h: 250 }, seal: { x: 420, y: 165, r: 108 }, axis: { y: 400, x0: 70, x1: 730 }, bars: { y: 470, x0: 70, x1: 730, gap: 62 } };
  const S = G.sheet;
  const write = seg(t, 0.2, 1.8);
  const chars = Math.floor(32 * seg(t, 1.0, 2.4));
  const stamp = easeOut(seg(t, 2.4, 2.8));
  const cursor = seg(t, 3.0, 6.6);
  const step = (G.axis.x1 - G.axis.x0) / (HITS.length - 1);
  const bars = seg(t, 6.8, 7.6);
  const shimmer = ((t - 7.6) / 1.6) % 1;
  return (
    <Stage label="A forecast is frozen and hashed before outcomes arrive; outcomes are then scored against a same-as-last-time baseline. Scores are pending the backtest.">
      <g opacity={fade}>
        {/* forecast sheet writes itself */}
        <rect x={S.x} y={S.y} width={S.w} height={S.h} fill="#fff" stroke={C.ink} strokeWidth={1.2} />
        <rect x={S.x + 14} y={S.y + 14} width={12} height={12} fill={C.flowB} />
        <T x={S.x + 34} y={S.y + 25} size={ph ? 10 : 12} weight={500}>FORECAST</T>
        {Array.from({ length: 9 }, (_, i) => {
          const k = seg(write, i / 9, (i + 1) / 9);
          const wv = [0.86, 0.6, 0.78, 0.5, 0.82, 0.66, 0.44, 0.74, 0.58][i];
          return <line key={i} x1={S.x + 14} x2={r2(S.x + 14 + (S.w - 28) * wv * k)} y1={S.y + 52 + i * (S.h - 76) / 8} y2={S.y + 52 + i * (S.h - 76) / 8} stroke={i % 3 === 0 ? C.ink : C.ghost} strokeWidth={1.2} />;
        })}
        {/* hash */}
        <T x={S.x} y={S.y + S.h + (ph ? 22 : 26)} size={ph ? 10 : 12} track={false} fill={C.ink2}>
          {"SHA-256 " + hash.slice(0, ph ? Math.min(chars, 14) : chars) + (chars < 32 ? "▍" : "…")}
        </T>
        {/* seal */}
        {stamp > 0 && (
          <g transform={`translate(${G.seal.x} ${G.seal.y}) rotate(-8) scale(${r2(lerp(1.5, 1, stamp))})`} opacity={stamp}>
            <circle r={G.seal.r} fill="#fff" stroke={C.ink} strokeWidth={1.6} />
            <circle r={G.seal.r - 10} fill="none" stroke={C.ink} strokeWidth={0.8} strokeDasharray="2 4" className="seal-dash" />
            <path d={`M-10 ${ph ? -20 : -28} h20 v14 h-20 z M-6 ${ph ? -20 : -28} v-6 a6 6 0 0 1 12 0 v6`} fill="none" stroke={C.ink} strokeWidth={1.4} />
            <T x={0} y={ph ? 10 : 14} textAnchor="middle" weight={500} mono={false} size={ph ? 16 : 22} track={false}>FROZEN</T>
            <T x={0} y={ph ? 30 : 40} textAnchor="middle" size={ph ? 9 : 11}>{frozen}</T>
          </g>
        )}
        {/* wait: outcomes arrive along time */}
        <g opacity={sm(seg(t, 2.8, 3.2))}>
          <line x1={G.axis.x0} x2={G.axis.x1} y1={G.axis.y} y2={G.axis.y} stroke={C.ink} strokeWidth={1} />
          {HITS.map((_, i) => <line key={i} x1={r2(G.axis.x0 + i * step)} x2={r2(G.axis.x0 + i * step)} y1={G.axis.y - 7} y2={G.axis.y + 7} stroke={C.ink} strokeWidth={1} />)}
          <circle cx={r2(G.axis.x0 + (G.axis.x1 - G.axis.x0) * cursor)} cy={G.axis.y} r={5} fill="#fff" stroke={C.ink} strokeWidth={1.5} />
          {HITS.map((h, i) => {
            const at = i / (HITS.length - 1);
            const k = easeOut(seg(cursor, at - 0.02, at + 0.06));
            if (k <= 0) return null;
            return <circle key={i} cx={r2(G.axis.x0 + i * step)} cy={r2(lerp(G.axis.y - 70, G.axis.y - 22, k))} r={ph ? 6 : 7} fill={h ? C.flowB : "#fff"} stroke={h ? C.flow : C.ghost} strokeWidth={1.4} opacity={k} />;
          })}
        </g>
        {/* score: the comparison is pending */}
        <g opacity={bars}>
          {["SAME AS LAST TIME", "DRAWDOWN"].map((b, j) => {
            const y = G.bars.y + j * G.bars.gap;
            const w = G.bars.x1 - G.bars.x0 - 40;
            const sx = G.bars.x0 + w * (shimmer < 0 ? 0 : shimmer);
            return (
              <g key={b}>
                <T x={G.bars.x0} y={y} fill={j ? C.ink : C.ink2} size={11} weight={j ? 500 : 400}>{b}</T>
                <rect x={G.bars.x0} y={y + 10} width={w} height={18} fill="none" stroke={j ? C.ink : C.ghost} strokeDasharray="4 3" strokeWidth={1} />
                {t > 7.6 && <rect x={r2(Math.min(sx, G.bars.x0 + w - 30))} y={y + 11} width={30} height={16} fill={j ? C.flowW : C.wash} />}
                <T x={G.bars.x1} y={y + 24} textAnchor="end" size={14}>—</T>
              </g>
            );
          })}
          <T x={G.bars.x1} y={G.bars.y + 2 * G.bars.gap + 14} textAnchor="end" fill={C.ink2} size={11} weight={500}>PENDING BACKTEST</T>
        </g>
      </g>
    </Stage>
  );
}
