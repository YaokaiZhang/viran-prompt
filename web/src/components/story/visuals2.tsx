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
const SHORT: Record<string, string> = { model: "Drawdown model", rules: "Hand-written rules", calls_12m: "Calls in the last 12 months", same_month_last_year: "Same month last year" };
export function ModelScore({ clock }: { clock: Clock }) {
  const ph = usePhone();
  const t = useT(clock, 9.5, 8);
  const fade = 1 - seg(t, 8.8, 9.4);
  const rows = (ms: MethodScore[] | null): Row[] => {
    const m = modelRow(ms), r = rulesRow(ms);
    const rest = (ms ?? []).filter((x) => x !== m && x !== r).slice(0, 1);
    return [m, r, ...rest].filter((x): x is MethodScore => !!x).map((x) => ({ label: SHORT[x.key] ?? x.label, v: x.p_at_20, ours: x === m }));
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
            <T x={G.x0 + 14} y={y + (ph ? 4 : 6)} size={ph ? 10 : 12} weight={500} fill={C.flow}>{`"LIKELY" ALERTS · CHANCE ≥ ${likely.threshold} · ARCHIVE YEARS`}</T>
            <T x={G.x0 + 14} y={y + (ph ? 28 : 24)} size={ph ? 10 : 11} fill={C.ink2}>{`${pctS(likely.precision)} CAME TRUE · CATCH ${pctS(likely.recall)} OF ALL CALLS`}</T>
          </g>
        )}
      </g>
    </Stage>
  );
}

/* ================================================================== new pitch visuals (real numbers) */
const W = (ph: boolean) => (ph ? { x0: 16, x1: 384 } : { x0: 40, x1: 760 });
const fmtPct = (v: number, d = 0) => `${(v * 100).toFixed(d)}%`;

/* ------------------------------------------------------------------ 02 · the dataset is a ~3% sample (model.json + coverage.json + meta.json) */
export function CoverageGrid({ clock, datasetShare, archiveRows, liveRows, covered }: {
  clock: Clock; datasetShare: number; archiveRows: number; liveRows: number; covered: [number, number];
}) {
  const ph = usePhone();
  const t = useT(clock, 10, 8);
  const fade = 1 - seg(t, 9.3, 9.9);
  const G = ph ? { x0: 16, y0: 110, sq: 30, gap: 6 } : { x0: 40, y0: 120, sq: 36, gap: 7 };
  const units = datasetShare * 100; // e.g. 3.5 squares of 100
  const kDs = easeOut(seg(t, 0.4, 1.6));
  const kAdd = easeInOut(seg(t, 2.2, 5.2));
  const added = Math.floor(100 * kAdd);
  const gx = (i: number) => G.x0 + (i % 10) * (G.sq + G.gap);
  const gy = (i: number) => G.y0 + Math.floor(i / 10) * (G.sq + G.gap);
  const lx = ph ? G.x0 : G.x0 + 10 * (G.sq + G.gap) + 24;
  const ly = ph ? G.y0 + 10 * (G.sq + G.gap) + 16 : G.y0 + 10;
  const M = (v: number) => (v >= 1e6 ? `${(v / 1e6).toFixed(2)}M` : `${Math.round(v / 1e3)}k`);
  return (
    <Stage label={`Of 100 calls for tenders published on TED in 2026 by the dataset's buyers, the provided dataset holds about ${units.toFixed(1)}. We added the full TED record: ${M(archiveRows)} notices 2017-2025 and ${M(liveRows)} for 2026. Our sources cover ${fmtPct(covered[0])}-${fmtPct(covered[1])} of the calls we score.`}>
      <g opacity={fade}>
        <T x={G.x0} y={ph ? 34 : 44} size={ph ? 12 : 15} weight={500} mono={false} track={false}>{ph ? "100 TED calls of our buyers, 2026" : "100 calls for tenders on TED, 2026, from the dataset's own buyers"}</T>
        <T x={G.x0} y={ph ? 60 : 72} size={11} fill={C.ink2}>{ph ? "MEASURED · MODEL.JSON" : "MEASURED · COMPLETE TED RECORD VS PROVIDED DATASET"}</T>
        {Array.from({ length: 100 }, (_, i) => {
          const inDs = i < Math.ceil(units);
          const frac = inDs && i === Math.ceil(units) - 1 ? units - Math.floor(units) || 1 : 1;
          const isAdded = !inDs && i < added;
          return (
            <g key={i}>
              <rect x={r2(gx(i))} y={r2(gy(i))} width={G.sq} height={G.sq} fill={isAdded ? C.flowW : "#fff"} stroke={isAdded ? C.flow : C.ghost} strokeWidth={1} />
              {inDs && <rect x={r2(gx(i))} y={r2(gy(i))} width={r2(G.sq * frac * kDs)} height={G.sq} fill={C.ink} />}
            </g>
          );
        })}
        <g opacity={kDs}>
          <rect x={lx} y={ly} width={14} height={14} fill={C.ink} />
          <T x={lx + 24} y={ly + 12} size={12} weight={500}>{`PROVIDED DATASET · ${units.toFixed(1)}%`}</T>
          {!ph && <T x={lx + 24} y={ly + 32} size={11} fill={C.ink2}>OF ITS OWN BUYERS&apos; 2026 TED CALLS</T>}
        </g>
        <g opacity={easeOut(seg(t, 2.4, 3.2))}>
          <rect x={lx} y={ly + (ph ? 26 : 70)} width={14} height={14} fill={C.flowW} stroke={C.flow} />
          <T x={lx + 24} y={ly + (ph ? 38 : 82)} size={12} weight={500} fill={C.flow}>ADDED FROM PUBLIC TED DATA</T>
          {!ph && <>
            <T x={lx + 24} y={ly + 104} size={11} fill={C.ink2}>{`${M(archiveRows)} NOTICES · 2017–2025`}</T>
            <T x={lx + 24} y={ly + 124} size={11} fill={C.ink2}>{`${M(liveRows)} NOTICES · 2026`}</T>
          </>}
        </g>
        <g opacity={easeOut(seg(t, 5.6, 6.4))}>
          <line x1={lx} x2={ph ? 384 : 760} y1={ly + (ph ? 62 : 170)} y2={ly + (ph ? 62 : 170)} stroke={C.ink} />
          <T x={lx} y={ly + (ph ? 86 : 198)} size={ph ? 12 : 22} weight={500} mono={false} track={false}>{`${fmtPct(covered[0])}–${fmtPct(covered[1])}`}</T>
          <T x={lx + (ph ? 90 : 0)} y={ly + (ph ? 86 : 222)} size={11} fill={C.ink2}>OF CALLS WE SCORE ARE COVERED</T>
          {!ph && <T x={lx} y={ly + 242} size={11} fill={C.ink2}>BY AN EARLIER NOTICE IN OUR SOURCES</T>}
        </g>
      </g>
    </Stage>
  );
}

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
export function MoneyShare({ clock, quarters, chips }: { clock: Clock; quarters: Q[]; chips: { k: string; v: string }[] }) {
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
            <T x={x1} y={r2(y(g) - 5)} textAnchor="end" size={10} fill={C.mute}>{fmtPct(g)}</T>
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
        {chips.map((c, i) => {
          const cw = ph ? 368 : 232, cx = ph ? x0 : x0 + i * (cw + 12), cy = ph ? base + 36 + i * 44 : base + 50;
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

/* ------------------------------------------------------------------ 06 · (c) tender profile: EU-funded vs other lots (eu_profile.json) */
export function ProfileBars({ clock, rows }: { clock: Clock; rows: { label: string; pp: number; lo: number; hi: number; base: number }[] }) {
  const ph = usePhone();
  const t = useT(clock, 9, 7);
  const fade = 1 - seg(t, 8.3, 8.9);
  const { x0, x1 } = W(ph);
  const zx = ph ? 200 : 470, scale = ph ? 14 : 22; // px per pp
  const y0 = ph ? 130 : 150, rowH = ph ? 90 : 100;
  return (
    <Stage label={`EU-funded tenders compared with similar other tenders, TED award notices 2019-2023. ${rows.map((r) => `${r.label}: ${r.pp > 0 ? "+" : ""}${r.pp} percentage points (95% interval ${r.lo} to ${r.hi})`).join(". ")}.`}>
      <g opacity={fade}>
        <T x={x0} y={ph ? 34 : 44} size={ph ? 12 : 15} weight={500} mono={false} track={false}>{ph ? "EU-funded vs similar tenders" : "EU-funded tenders vs similar tenders (same country, year, category, procedure)"}</T>
        <T x={x0} y={ph ? 58 : 70} size={11} fill={C.ink2}>REAL · TED AWARD NOTICES 2019–2023 · PERCENTAGE POINTS</T>
        <line x1={zx} x2={zx} y1={y0 - 30} y2={y0 + rows.length * rowH - 30} stroke={C.ink} />
        <T x={zx} y={y0 - 38} textAnchor="middle" size={10} fill={C.ink2}>NO DIFFERENCE</T>
        {rows.map((r, i) => {
          const k = easeInOut(seg(t, 0.6 + i * 0.5, 1.8 + i * 0.5));
          const y = y0 + i * rowH;
          const w = r.pp * scale * k;
          const good = r.pp < 0; // fewer single bids or failures reads green, more reads red
          const col = good ? C.flow : C.stop;
          return (
            <g key={i}>
              <T x={x0} y={y - 6} size={ph ? 11 : 13} weight={500} mono={false} track={false}>{r.label}</T>
              <rect x={r2(Math.min(zx, zx + w))} y={y + 6} width={r2(Math.abs(w))} height={26} fill={good ? C.flowW : C.stopW} stroke={col} />
              <line x1={r2(zx + r.lo * scale)} x2={r2(zx + r.hi * scale)} y1={y + 19} y2={y + 19} stroke={C.ink} opacity={k} />
              <T x={r2(r.pp < 0 ? zx + r.lo * scale - 10 : zx + r.hi * scale + 10)} y={y + 25} textAnchor={r.pp < 0 ? "end" : "start"} size={ph ? 13 : 16} weight={500} fill={col} opacity={k}>{`${r.pp > 0 ? "+" : ""}${r.pp} pp`}</T>
              {!ph && <T x={x1} y={y - 6} textAnchor="end" size={10} fill={C.mute}>{`OTHER TENDERS: ${fmtPct(r.base)}`}</T>}
            </g>
          );
        })}
      </g>
    </Stage>
  );
}

/* ------------------------------------------------------------------ 07 · Polish procurement plans: backtest with vs without plans */
export function PlansEarly({ clock, bars }: { clock: Clock; bars: Bar[] }) {
  const ph = usePhone();
  const t = useT(clock, 8, 6.5);
  const fade = 1 - seg(t, 7.4, 7.9);
  const { x0 } = W(ph);
  return (
    <Stage label={`Polish procurement plans, backtest average precision: ${bars.map((b) => `${b.label}: ${b.text}`).join(". ")}. Tested, no extra lift, not in the score.`}>
      <g opacity={fade}>
        <T x={x0} y={ph ? 34 : 44} size={ph ? 12 : 15} weight={500} mono={false} track={false}>{ph ? "New buyer + category pairs with a TED call" : "New buyer + category pairs that got a TED call"}</T>
        <T x={x0} y={ph ? 58 : 70} size={11} fill={C.ink2}>AVERAGE PRECISION · TESTED · NOT IN THE SCORE</T>
        <Bars t={t} bars={bars} max={0.35} y0={ph ? 130 : 170} rowH={ph ? 80 : 90} labelW={250} ph={ph} />
      </g>
    </Stage>
  );
}
