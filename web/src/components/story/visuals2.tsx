"use client";
import type { ReactNode } from "react";
import { Stage, T, C, usePhone } from "./Stage";
import { seg, sm, lerp, easeInOut, easeOut } from "@/lib/motion";
import { useLoopClock, useReducedMotion } from "@/lib/hooks";
import type { Clock } from "./Chapter";
import { MODEL, modelRow, rulesRow, type MethodScore } from "@/data/model";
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

/* ------------------------------------------------------------------ 08 · proof: the measured model (model.json) as unit squares */
type Row = { label: string; v: number | null; ours: boolean };
export function ModelScore({ clock }: { clock: Clock }) {
  const ph = usePhone();
  const t = useT(clock, 9.5, 8);
  const fade = 1 - seg(t, 8.8, 9.4);
  const rows = (ms: MethodScore[] | null): Row[] => {
    const m = modelRow(ms), r = rulesRow(ms);
    const rest = (ms ?? []).filter((x) => x !== m && x !== r).slice(0, 1);
    return [m, r, ...rest].filter((x): x is MethodScore => !!x).map((x) => ({ label: x.label, v: x.p_at_20, ours: x === m }));
  };
  const groups = [
    { title: ph ? "ARCHIVE YEARS" : "ARCHIVE YEARS · WALK-FORWARD", rows: rows(MODEL.methods.archive) },
    { title: ph ? "2026 CHECK" : "2026 · COMPLETE EU JOURNAL RECORDS", rows: rows(MODEL.methods.ted2026) },
  ].filter((g) => g.rows.length);
  const likely = MODEL.tiers.find((x) => x.key === "likely");
  const G = ph ? { x0: 16, sq: 15.5, gap: 2.5, y0: 64, rowH: 60, labelW: 0, groupGap: 40 } : { x0: 40, sq: 19, gap: 4, y0: 92, rowH: 62, labelW: 200, groupGap: 44 };
  const sqX = (j: number) => G.x0 + G.labelW + j * (G.sq + G.gap);
  let y = G.y0;
  let n = 0; // running row index, for the stagger
  const pctS = (v: number | null | undefined) => (v == null ? "—" : `${Math.round(v * 100)}%`);
  const label = groups.map((g) => `${g.title}: ${g.rows.map((r) => `${r.label} ${r.v == null ? "not measured" : `${Math.round(r.v * 20)} of 20`}`).join(", ")}`).join(". ");
  return (
    <Stage label={`Of the 20 buyer and category pairs ranked highest each month, how many published a call that month. ${label}.${likely ? ` Likely alerts: ${pctS(likely.precision)} came true, catching ${pctS(likely.recall)} of calls.` : ""}`}>
      <g opacity={fade}>
        <T x={G.x0} y={ph ? 24 : 40} size={ph ? 12 : 15} weight={500} mono={false} track={false}>{ph ? "Top 20 pairs a month: how many published" : "Of the 20 pairs ranked highest each month, how many published a call"}</T>
        {groups.map((g, gi) => {
          const gy = y;
          y += 22 + g.rows.length * G.rowH + G.groupGap;
          return (
            <g key={gi} opacity={easeOut(seg(t, 0.2 + gi * 0.3, 0.8 + gi * 0.3))}>
              <T x={G.x0} y={gy} size={11} fill={C.ink2}>{g.title}</T>
              <line x1={G.x0} x2={ph ? 384 : 760} y1={gy + 8} y2={gy + 8} stroke={C.ink} strokeWidth={1} />
              {g.rows.map((r, ri) => {
                const ry = gy + 22 + ri * G.rowH + (ph ? 22 : 0);
                const count = r.v == null ? 0 : Math.round(r.v * 20);
                const start = 0.8 + (n++) * 0.55;
                const shown = Math.floor(count * easeInOut(seg(t, start, start + 1.4)));
                const col = r.ours ? C.flow : C.ink2;
                return (
                  <g key={ri}>
                    <T x={G.x0} y={ph ? ry - 8 : ry + G.sq / 2 + 4} size={ph ? 10 : 12} weight={r.ours ? 500 : 400} fill={r.ours ? C.ink : C.ink2} mono={false} track={false}>{r.label}</T>
                    {Array.from({ length: 20 }, (_, j) => (
                      <rect key={j} x={r2(sqX(j))} y={ry} width={G.sq} height={G.sq}
                        fill={j < shown ? col : r.v == null ? "url(#hatch-wait)" : "#fff"} stroke={j < shown ? col : C.ghost} strokeWidth={1}
                        strokeDasharray={r.v == null ? "3 2" : undefined} />
                    ))}
                    <T x={ph ? 384 : 760} y={ph ? ry - 8 : ry + G.sq / 2 + 5} textAnchor="end" size={ph ? 11 : 14} weight={500} fill={r.ours ? C.flow : C.ink2}>{r.v == null ? "—" : `${shown}/20`}</T>
                  </g>
                );
              })}
            </g>
          );
        })}
        {likely && (
          <g opacity={easeOut(seg(t, 4.2, 4.9))}>
            <rect x={G.x0} y={y - 18} width={ph ? 368 : 720} height={ph ? 62 : 52} fill={C.flowW} stroke={C.flow} strokeWidth={1} />
            <T x={G.x0 + 14} y={y + (ph ? 4 : 6)} size={ph ? 10 : 12} weight={500} fill={C.flow}>{`"LIKELY" ALERTS · CHANCE ≥ ${likely.threshold}`}</T>
            <T x={G.x0 + 14} y={y + (ph ? 28 : 24)} size={ph ? 10 : 11} fill={C.ink2}>{`${pctS(likely.precision)} CAME TRUE · CATCH ${pctS(likely.recall)} OF ALL CALLS`}</T>
          </g>
        )}
      </g>
    </Stage>
  );
}
