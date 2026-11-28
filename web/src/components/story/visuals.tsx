"use client";
import { Stage, T, Halo, C, usePhone } from "./Stage";
import { Sheet } from "@/components/shared/Sheet";
import { seg, sm, lerp, easeInOut, easeOut, easeDrain } from "@/lib/motion";
import { rungs, isFilled, profile, LIP } from "@/lib/vessel";
import { BOOK_ROWS, BOOK_SHUFFLE, CASCADE, CLIFF_AGG, CLIFF_STOPS, type SignalKey } from "@/data/sim";
import { FACTS } from "@/data/facts";

const r2 = (v: number) => Math.round(v * 100) / 100;

/** A pot drawn with the shared profile: rungs, end dots, lip. */
function Pot({ cx, top, bottom, halfW, n = 24, level, near = false, draw = 1, flowNear = false }: {
  cx: number; top: number; bottom: number; halfW: number; n?: number; level: number; near?: boolean; draw?: number; flowNear?: boolean;
}) {
  const rs = rungs(n, top, bottom, halfW);
  return (
    <g>
      <line x1={cx - LIP * halfW} x2={cx + LIP * halfW} y1={top - 7} y2={top - 7} stroke={C.ink} strokeWidth={1} opacity={draw} />
      {rs.map((r) => {
        const f = isFilled(r.t, level);
        const isNear = (near || flowNear) && f && Math.abs(1 - r.t - level) < 0.09;
        const k = sm(seg(draw, (r.i / n) * 0.5, (r.i / n) * 0.5 + 0.5));
        const hw = r.r * k;
        return (
          <g key={r.i}>
            <line x1={r2(cx - hw)} x2={r2(cx + hw)} y1={r2(r.y)} y2={r2(r.y)} stroke={isNear ? C.flowB : f ? C.ink : C.line} strokeWidth={1} />
            {k > 0.95 && <><circle cx={r2(cx - hw)} cy={r2(r.y)} r={1.7} fill={f ? C.ink : C.ghost} /><circle cx={r2(cx + hw)} cy={r2(r.y)} r={1.7} fill={f ? C.ink : C.ghost} /></>}
          </g>
        );
      })}
    </g>
  );
}

/* ------------------------------------------------------------------ 01 · the problem → the shift */
const SPEC_W = [0.9, 0.7, 0.85, 0.6, 0.9, 0.75, 0.5, 0.82, 0.64];
export function Opening({ p }: { p: number }) {
  const ph = usePhone();
  const G = ph
    ? { axis: 420, x0: 16, x1: 384, pub: 300, pubTop: 120, sheet: { x: 44, y: 190, w: 150, h: 190 }, pot: { cx: 150, top: 130, bottom: 380, hw: 120 }, lands: [180, 222, 264], tick0: 306, tickStep: 2.1, fig: 60, counter: { x: 384, y: 512 }, s: 22 }
    : { axis: 480, x0: 40, x1: 760, pub: 600, pubTop: 120, sheet: { x: 260, y: 150, w: 210, h: 280 }, pot: { cx: 330, top: 130, bottom: 430, hw: 190 }, lands: [400, 460, 520], tick0: 610, tickStep: 4.3, fig: 96, counter: { x: 760, y: 600 }, s: 30 };
  const S = G.sheet;
  const phaseA = 1 - seg(p, 0.4, 0.48);
  const dotIn = easeInOut(seg(p, 0.12, 0.26));
  const d = seg(p, 0.24, 0.4);
  const remaining = Math.round(35 * (1 - d));
  const morph = easeInOut(seg(p, 0.42, 0.54));
  const restIn = seg(p, 0.5, 0.56);
  const level = p < 0.66 ? 0.92 * easeOut(seg(p, 0.55, 0.66)) : 0.92 * (1 - 0.75 * easeDrain(seg(p, 0.66, 1)));
  const rs = rungs(24, G.pot.top, G.pot.bottom, G.pot.hw);
  const drops = [0.74, 0.84, 0.94];
  const youX = p < 0.78 ? lerp(G.x1 + 20, G.pub, dotIn) : lerp(G.pub, G.lands[0], easeInOut(seg(p, 0.78, 0.9)));
  const early = seg(p, 0.9, 0.97);
  const lineY = (i: number) => S.y + 34 + i * ((S.h - 60) / 8);
  return (
    <Stage label="A supplier meets the tender on publication day with 35 days left; watching the pot of money behind it shows the tenders months earlier.">
      {/* axis + published marker */}
      <line x1={G.x0} x2={G.x1} y1={G.axis} y2={G.axis} stroke={C.ink} strokeWidth={1} />
      <line x1={G.pub} x2={G.pub} y1={G.pubTop} y2={G.axis} stroke={C.ink} strokeWidth={1} />
      <T x={G.pub} y={G.pubTop - 12} textAnchor="middle">PUBLISHED</T>

      {/* phase A: spec writes itself, countdown */}
      <g opacity={phaseA}>
        <rect x={S.x} y={S.y} width={S.w} height={S.h} fill="#fff" stroke={C.ink} strokeWidth={1} />
        <T x={S.x} y={S.y - 14} fill={C.ink2}>SPEC WRITTEN BY OTHERS</T>
        {Array.from({ length: 35 }, (_, i) => (
          <line key={i} x1={G.tick0 + i * G.tickStep} x2={G.tick0 + i * G.tickStep} y1={G.axis + 12} y2={G.axis + 30}
            stroke={i < 8 ? C.stop : C.ink} strokeWidth={ph ? 1 : 1.5} opacity={seg(p, 0.2, 0.26) * (i < remaining ? 1 : 0)} />
        ))}
        <g opacity={seg(p, 0.22, 0.28)}>
          <text x={G.counter.x} y={G.counter.y} textAnchor="end" fontFamily="var(--font-display)" fontWeight={500} fontSize={G.fig} letterSpacing={-2} fill={remaining <= 8 ? C.stop : C.ink}>{remaining}</text>
          <T x={G.counter.x - (ph ? 72 : 120)} y={G.counter.y} textAnchor="end" fill={C.ink2}>DAYS LEFT</T>
        </g>
      </g>
      {/* the 9 spec lines: they write, then become rungs of the pot */}
      {SPEC_W.map((w, i) => {
        const write = seg(p, i * 0.02, i * 0.02 + 0.06);
        const r = rs[3 + i * 2];
        const ax1 = S.x + 18, ax2 = S.x + 18 + (S.w - 36) * w * write, ay = lineY(i);
        const f = isFilled(r.t, level);
        const x1 = lerp(ax1, G.pot.cx - r.r, morph), x2 = lerp(ax2, G.pot.cx + r.r, morph), y = lerp(ay, r.y, morph);
        return <line key={i} x1={r2(x1)} x2={r2(x2)} y1={r2(y)} y2={r2(y)} stroke={morph < 1 ? (write > 0 ? C.ink : C.ghost) : f ? C.ink : C.line} strokeWidth={1} />;
      })}
      {restIn > 0 && (
        <g opacity={restIn}>
          <Pot cx={G.pot.cx} top={G.pot.top} bottom={G.pot.bottom} halfW={G.pot.hw} level={level} flowNear={p < 0.66} />
        </g>
      )}
      {restIn > 0.5 && (
        <g opacity={seg(p, 0.56, 0.6) * (1 - early * 0.0)}>
          <line x1={G.pot.cx + profile(0.04) * G.pot.hw + 10} x2={G.pot.cx + profile(0.04) * G.pot.hw + 40} y1={G.pot.top + 4} y2={G.pot.top + 4} stroke={C.ink} strokeWidth={1} />
          <T x={G.pot.cx + profile(0.04) * G.pot.hw + 46} y={G.pot.top + 8}>DEADLINE</T>
        </g>
      )}
      {/* tenders drop from the spout, months before publication day */}
      {drops.map((s, i) => {
        const k = easeInOut(seg(p, s - 0.09, s));
        if (k <= 0) return null;
        const sw = ph ? 22 : 30, sh = ph ? 28 : 38;
        const x0 = G.pot.cx, y0 = G.pot.bottom + 8, x2 = G.lands[i], y2 = G.axis - sh, cx = (x0 + x2) / 2, cy = G.axis - sh - 10;
        const x = (1 - k) ** 2 * x0 + 2 * (1 - k) * k * cx + k * k * x2;
        const y = (1 - k) ** 2 * y0 + 2 * (1 - k) * k * cy + k * k * y2;
        return (
          <g key={i}>
            <Sheet x={r2(x - sw / 2)} y={r2(y)} w={sw} h={sh} color={k < 1 ? C.flow : C.ink} />
            {k >= 1 && <T x={x2} y={G.axis + (ph ? 26 : 24)} textAnchor="middle" fill={C.flow} size={14} weight={500}>↓</T>}
          </g>
        );
      })}
      {early > 0 && (
        <g opacity={early}>
          <path d={`M${G.lands[0]} ${G.axis + 40} v8 H${G.pub} v-8`} fill="none" stroke={C.flow} strokeWidth={1} />
          <T x={(G.lands[0] + G.pub) / 2} y={G.axis + (ph ? 74 : 72)} textAnchor="middle" fill={C.flow} weight={500}>MONTHS EARLY</T>
        </g>
      )}
      {/* the supplier */}
      <g opacity={seg(p, 0.12, 0.16)} transform={`translate(${r2(youX)} ${G.axis})`}>
        <circle r={ph ? 7 : 7} fill="#fff" stroke={C.ink} strokeWidth={1.5} />
      </g>
    </Stage>
  );
}

/* ------------------------------------------------------------------ 02 · cliff */
export function CliffBars({ p }: { p: number }) {
  const ph = usePhone();
  const base = ph ? 440 : 520, maxH = ph ? 300 : 380;
  const step = ph ? 23.5 : 44, bw = ph ? 16 : 30, x0 = ph ? 14 : 64;
  const f = sm(seg(p, 0.6, 0.8));
  const drop = (ph ? 18 : 24) * f;
  const x = (i: number) => x0 + i * step;
  const xAug = x(8) + bw + (step - bw) / 2, xDec = x(12) + bw + (step - bw) / 2;
  const top = ph ? 110 : 90;
  return (
    <Stage label="Tender volume rises until 31 August 2026 and falls to near zero after 31 December 2026, when the EU recovery money stops.">
      {CLIFF_AGG.map((v, i) => {
        const g = easeOut(seg(p, i * 0.035, i * 0.035 + 0.08));
        const post = i >= 13;
        const hFull = v > 0.2 ? v * maxH : 0.82 * maxH * (1 - (i - 13) * 0.04);
        const h = (post ? lerp(hFull, 0.08 * maxH, f) : v * maxH) * g;
        const b = post ? base + drop : base;
        const forecast = i >= 12;
        const hatch = post && f > 0.5;
        return (
          <rect key={i} x={x(i)} y={r2(b - h)} width={bw} height={r2(h)}
            fill={hatch ? "url(#hatch-stop)" : forecast ? "#fff" : C.flowB}
            stroke={hatch ? C.stop : forecast ? C.flow : "none"} strokeWidth={1} strokeDasharray={forecast ? "4 3" : undefined} />
        );
      })}
      <path d={`M${ph ? 4 : 40} ${base} H${xDec} V${r2(base + drop)} H${ph ? 396 : 770}`} fill="none" stroke={C.ink} strokeWidth={1.5} />
      <line x1={xAug} x2={xAug} y1={top} y2={base} stroke={C.ink} strokeWidth={1} />
      <T x={xAug - 6} y={top - 4} textAnchor="end">31 AUG</T>
      <line x1={xDec} x2={xDec} y1={top - (ph ? 30 : 16)} y2={r2(base + drop)} stroke={C.stop} strokeWidth={2} />
      <T x={xDec + 6} y={top - (ph ? 22 : 20)} fill={C.stop}>31 DEC</T>
      {!ph && <T x={xDec + 6} y={top - 4} fill={C.stop}>THE CLIFF</T>}
      <T x={x(0)} y={base + 26} fill={C.ink2} size={11}>DEC 25</T>
      <T x={x(8) + bw / 2} y={base + 26} textAnchor="middle" fill={C.ink2} size={11}>AUG 26</T>
      <T x={x(15) + bw} y={r2(base + drop + 26)} textAnchor="end" fill={C.ink2} size={11}>MAR 27</T>
      <g opacity={seg(p, 0.8, 0.9)}>
        {ph
          ? <T x={16} y={200} fill={C.stop} weight={500}>⊘ {CLIFF_STOPS.length} STOP ALERTS</T>
          : <T x={xDec + 12} y={base - 90} fill={C.stop} weight={500}>⊘ {CLIFF_STOPS.length} STOP ALERTS</T>}
      </g>
    </Stage>
  );
}

/* ------------------------------------------------------------------ 03 · loans (Tallinn, historical) */
export function LoanToTenders({ p }: { p: number }) {
  const ph = usePhone();
  const e = easeOut(seg(p, 0, 0.3));
  const st = easeOut(seg(p, 0.28, 0.34));
  const line = seg(p, 0.3, 0.4);
  const fill = seg(p, 0.38, 0.5);
  const G = ph
    ? { card: { x: 16, y: 44, w: 368, h: 176 }, pot: { cx: 200, top: 268, bottom: 400, hw: 92, n: 16 }, axis: 520, xm: (m: number) => 20 + m * 12, line: null as null | number[] }
    : { card: { x: 40, y: 70, w: 320, h: 190 }, pot: { cx: 580, top: 70, bottom: 360, hw: 160, n: 24 }, axis: 580, xm: (m: number) => 60 + m * 22, line: [360, 165, 450] };
  const K = G.card;
  const sheetsAt = [8, 11, 14, 18, 22];
  const starts = [0.58, 0.66, 0.74, 0.82, 0.9];
  const sw = ph ? 20 : 26, sh = ph ? 26 : 34;
  const spoutY = G.pot.bottom + 10;
  return (
    <Stage label="Real case: the EIB loan to Tallinn, about €100 million, signed 23 December 2021, fills a pot; the loans signal puts its tenders 6 to 24 months later, June 2022 to December 2023.">
      <g opacity={e} transform={`translate(0 ${r2((1 - e) * 40)})`}>
        <rect x={K.x} y={K.y - (ph ? 34 : 34)} width={ph ? 186 : 170} height={ph ? 26 : 22} fill="#fff" stroke={C.ink} strokeWidth={1} />
        <T x={K.x + 8} y={K.y - (ph ? 16 : 18)} size={11}>REAL · EIB PROJECT</T>
        <rect x={K.x} y={K.y} width={K.w} height={K.h} fill="#fff" stroke={C.ink} strokeWidth={1} />
        <T x={K.x + 18} y={K.y + 34} size={15} weight={500} track={false}>EIB {FACTS.eib.project}</T>
        <T x={K.x + 18} y={K.y + 62} size={11} track={false} fill={C.ink2}>TALLINN SUSTAINABLE</T>
        <T x={K.x + 18} y={K.y + (ph ? 84 : 80)} size={11} track={false} fill={C.ink2}>INFRASTRUCTURE</T>
        <text x={K.x + 18} y={K.y + (ph ? 128 : 126)} fontFamily="var(--font-display)" fontWeight={500} fontSize={ph ? 36 : 34} letterSpacing={-1} fill={C.ink}>{FACTS.eib.amountLabel}</text>
        <T x={K.x + 18} y={K.y + K.h - 18} size={11} fill={C.ink2}>SIGNED {FACTS.eib.signed.toUpperCase()}</T>
        {st > 0 && (
          <g opacity={st} transform={`translate(${K.x + K.w - 62} ${K.y + 40}) rotate(-6) scale(${r2(lerp(1.3, 1, st))})`}>
            <rect x={-46} y={-16} width={92} height={32} fill="#fff" stroke={C.ink} strokeWidth={2} />
            <T x={0} y={5} textAnchor="middle" weight={500} size={12}>SIGNED</T>
          </g>
        )}
      </g>
      {G.line && <line x1={G.line[0]} y1={G.line[1]} x2={r2(G.line[0] + (G.line[2] - G.line[0]) * line)} y2={G.line[1]} stroke={C.ink} strokeWidth={1} />}
      {ph && <line x1={200} y1={K.y + K.h} x2={200} y2={r2(K.y + K.h + 30 * line)} stroke={C.ink} strokeWidth={1} />}
      {line > 0 && (
        <g opacity={seg(p, 0.33, 0.4)}>
          <Pot cx={G.pot.cx} top={G.pot.top} bottom={G.pot.bottom} halfW={G.pot.hw} n={G.pot.n} level={fill} />
        </g>
      )}
      <g opacity={seg(p, 0.48, 0.56)}>
        <rect x={G.xm(6)} y={G.axis - (ph ? 80 : 100)} width={G.xm(24) - G.xm(6)} height={ph ? 80 : 100} fill={C.flowW} opacity={seg(p, 0.5, 0.6)} />
        <line x1={ph ? 8 : 40} x2={ph ? 392 : 760} y1={G.axis} y2={G.axis} stroke={C.ink} strokeWidth={1} />
        <line x1={G.xm(0)} x2={G.xm(0)} y1={G.axis - 6} y2={G.axis + 6} stroke={C.ink} strokeWidth={1} />
        {!ph && <T x={G.xm(0)} y={G.axis + 28} size={11}>DEC 21</T>}
        <T x={G.xm(6)} y={G.axis + 28} fill={C.flow} size={11}>JUN 22</T>
        <T x={G.xm(24)} y={G.axis + 28} textAnchor="end" fill={C.flow} size={11}>DEC 23</T>
      </g>
      {sheetsAt.map((m, i) => {
        const kk = easeInOut(seg(p, starts[i], starts[i] + 0.07));
        if (kk <= 0) return null;
        const tx = G.xm(m) - sw / 2, ty = G.axis - sh;
        const x = lerp(G.pot.cx - sw / 2, tx, kk), y = lerp(spoutY, ty, kk);
        return (
          <g key={i}>
            {kk < 1 && <line x1={G.pot.cx} y1={spoutY} x2={r2(x + sw / 2)} y2={r2(y)} stroke={C.flow} strokeWidth={1} strokeDasharray="2 3" />}
            <Sheet x={r2(x)} y={r2(y)} w={sw} h={sh} color={kk < 1 ? C.flow : C.ink} />
          </g>
        );
      })}
    </Stage>
  );
}

/* ------------------------------------------------------------------ 04 · cap */
export function CapGauge({ p }: { p: number }) {
  const ph = usePhone();
  const v = seg(p, 0, 0.7);
  const G = ph
    ? { cx: 200, cy: 180, r: 140, sw: 16, fig: 60, bar: { x0: 30, x1: 370, y: 450 } }
    : { cx: 400, cy: 250, r: 200, sw: 18, fig: 88, bar: { x0: 100, x1: 700, y: 540 } };
  const a0 = 160, sweep = 220;
  const pt = (deg: number, rr = G.r) => [r2(G.cx + rr * Math.cos((deg * Math.PI) / 180)), r2(G.cy + rr * Math.sin((deg * Math.PI) / 180))];
  const arc = (from: number, to: number) => {
    const [x1, y1] = pt(from), [x2, y2] = pt(to);
    return `M${x1} ${y1} A${G.r} ${G.r} 0 ${to - from > 180 ? 1 : 0} 1 ${x2} ${y2}`;
  };
  const hot = v > 0.9;
  const [nx, ny] = pt(a0 + sweep * v, G.r * 0.78);
  const B = G.bar, span = B.x1 - B.x0;
  const cur = B.x0 + span * 0.62 * v;
  const ruleX = B.x0 + span * 0.62;
  const rule = seg(p, 0.7, 0.76);
  const br = seg(p, 0.74, 0.8);
  const pop = easeOut(seg(p, 0.8, 0.88));
  const capTop = G.cy + G.r * 0.3 + 10, figBase = capTop + G.fig * 0.72;
  return (
    <Stage label="A framework contract's spending cap fills to 100% when only 62% of its calendar has passed, so the re-tender comes about seven months before its end date (simulated).">
      <path d={arc(a0, a0 + sweep)} fill="none" stroke={C.line} strokeWidth={G.sw} />
      {v > 0.002 && <path d={arc(a0, a0 + sweep * v)} fill="none" stroke={hot ? C.stop : C.flowB} strokeWidth={G.sw} />}
      <line x1={G.cx} y1={G.cy} x2={nx} y2={ny} stroke={C.ink} strokeWidth={2} />
      <circle cx={G.cx} cy={G.cy} r={6} fill={C.ink} />
      <text x={G.cx} y={r2(figBase)} textAnchor="middle" fontFamily="var(--font-display)" fontWeight={500} fontSize={G.fig} letterSpacing={-2.5} fill={hot ? C.stop : C.ink} style={{ fontFeatureSettings: '"tnum"' }}>{Math.round(v * 100)}%</text>
      <T x={G.cx} y={r2(figBase + 24)} textAnchor="middle" fill={C.ink2}>OF CAP SPENT</T>
      {/* calendar */}
      <line x1={B.x0} x2={B.x1} y1={B.y} y2={B.y} stroke={C.ink} strokeWidth={1} />
      <rect x={B.x0} y={B.y - 6} width={r2(cur - B.x0)} height={12} fill={C.wash} />
      <line x1={B.x0} x2={B.x0} y1={B.y - 10} y2={B.y + 10} stroke={C.ink} strokeWidth={1} />
      <line x1={B.x1} x2={B.x1} y1={B.y - 10} y2={B.y + 10} stroke={C.ink} strokeWidth={1} />
      <T x={B.x0} y={ph ? B.y - 18 : B.y + 30} size={11}>START</T>
      <T x={B.x1} y={ph ? B.y - 18 : B.y + 30} textAnchor="end" size={11}>END DATE</T>
      <path d={`M${r2(cur)} ${B.y - 12} l-5 -8 h10 z`} fill={C.ink} />
      {rule > 0 && <line x1={ruleX} x2={ruleX} y1={B.y - 90} y2={r2(B.y - 90 + 100 * rule)} stroke={C.stop} strokeWidth={2} />}
      {br > 0 && (
        <g opacity={br}>
          <path d={`M${ruleX} ${B.y + (ph ? 20 : 44)} v8 H${B.x1} v-8`} fill="none" stroke={C.ink} strokeWidth={1} />
          <T x={(ruleX + B.x1) / 2} y={B.y + (ph ? 54 : 76)} textAnchor="middle" size={11}>{ph ? "7 MO EARLY" : "7 MO BEFORE THE END DATE"}</T>
        </g>
      )}
      {pop > 0 && (
        <g transform={`translate(${ruleX + 10} ${B.y - (ph ? 76 : 84)}) scale(${r2(lerp(0.6, 1, pop))})`} opacity={pop}>
          <Sheet x={0} y={0} w={ph ? 20 : 24} h={ph ? 26 : 30} color={C.flow} />
          <T x={ph ? 28 : 32} y={ph ? 19 : 20} fill={C.flow} weight={500}>↓ RE-TENDER</T>
        </g>
      )}
    </Stage>
  );
}

/* ------------------------------------------------------------------ 05 · election */
export function ElectionOrder({ p }: { p: number }) {
  const ph = usePhone();
  const b1 = easeInOut(seg(p, 0, 0.1)), b2 = easeInOut(seg(p, 0.08, 0.18));
  const box = ph ? { x: 16, y: 70, w: 110, h: 80 } : { x: 60, y: 330, w: 130, h: 100 };
  const slot = { x1: box.x + box.w * 0.3, x2: box.x + box.w * 0.7 };
  const BL = ph
    ? [
      { x: 16, y: 190, w: 170, h: 84, l1: "STUDIES &", l2: "ADVISERS", n: 1, fill: C.wash, stroke: C.ink2, s: 0.2, order: "FIRST" },
      { x: 16, y: 290, w: 270, h: 104, l1: "MULTI-YEAR", l2: "INVESTMENT PLAN", n: 2, fill: C.wash, stroke: C.ink, s: 0.45, order: "THEN" },
      { x: 16, y: 410, w: 368, h: 130, l1: "WORKS &", l2: "EQUIPMENT", n: 4, fill: C.flowW, stroke: C.flow, s: 0.7, order: "THEN" },
    ]
    : [
      { x: 230, y: 560 - 122, w: 110, h: 122, l1: "STUDIES &", l2: "ADVISERS", n: 1, fill: C.wash, stroke: C.ink2, s: 0.2, order: "FIRST" },
      { x: 360, y: 560 - 186, w: 160, h: 186, l1: "MULTI-YEAR", l2: "INVESTMENT PLAN", n: 2, fill: C.wash, stroke: C.ink, s: 0.45, order: "THEN" },
      { x: 540, y: 560 - 256, w: 210, h: 256, l1: "WORKS &", l2: "EQUIPMENT", n: 4, fill: C.flowW, stroke: C.flow, s: 0.7, order: "THEN" },
    ];
  const bw = ph ? 20 : 24, bh = ph ? 26 : 32;
  return (
    <Stage label="After the March 2026 French municipal elections, new councils buy in order: studies and advisers first, then the multi-year investment plan, then works.">
      {/* ballots end half-sunk in the slot */}
      {[b1, b2].map((k, i) => {
        const x = slot.x1 + 6 + i * (bw + 4);
        const y = lerp(box.y - 120, box.y - bh / 2, k);
        return (
          <g key={i} opacity={seg(k, 0, 0.1)}>
            <rect x={r2(x)} y={r2(y)} width={bw} height={bh} fill="#fff" stroke={C.ink} strokeWidth={1} />
            <path d={`M${r2(x + 5)} ${r2(y + bh * 0.42)} l4 4 l8 -9`} fill="none" stroke={C.ink} strokeWidth={1.25} />
          </g>
        );
      })}
      <rect x={box.x} y={box.y} width={box.w} height={box.h} fill="#fff" stroke={C.ink} strokeWidth={1} />
      <line x1={box.x} x2={slot.x1} y1={box.y} y2={box.y} stroke={C.ink} strokeWidth={2} />
      <line x1={slot.x2} x2={box.x + box.w} y1={box.y} y2={box.y} stroke={C.ink} strokeWidth={2} />
      {!ph && <line x1={220} x2={770} y1={560} y2={560} stroke={C.ink} strokeWidth={1} />}
      {BL.map((b, bi) => {
        const k = easeOut(seg(p, b.s, b.s + 0.15));
        if (k <= 0) return null;
        const x = lerp(b.x - 80, b.x, k);
        const locked = k >= 0.999;
        return (
          <g key={bi}>
            <g opacity={k}>
              <rect x={r2(x)} y={b.y} width={b.w} height={b.h} fill={b.fill} stroke={b.stroke} strokeWidth={1} />
              {locked && <line x1={r2(x)} x2={r2(x + b.w)} y1={b.y} y2={b.y} stroke={C.ink} strokeWidth={2} />}
              <T x={r2(x + 12)} y={b.y + 26} size={11}>{b.l1}</T>
              <T x={r2(x + 12)} y={b.y + (ph ? 46 : 44)} size={11}>{b.l2}</T>
              {ph
                ? <T x={r2(x + b.w - 12)} y={b.y + b.h - 12} textAnchor="end" fill={C.ink2} size={11}>{b.order}</T>
                : <T x={r2(x + b.w / 2)} y={588} textAnchor="middle" fill={C.ink2}>{b.order}</T>}
            </g>
            {Array.from({ length: b.n }, (_, i) => {
              const s0 = b.s + 0.15 + i * 0.025;
              const kk = easeOut(seg(p, s0, s0 + 0.06));
              if (kk <= 0) return null;
              const sx = ph ? (bi === 2 ? b.x + b.w - 24 - i * 26 : b.x + b.w + 10 + i * 26) : b.x + 10 + i * 28;
              const sy = ph ? (bi === 2 ? b.y + b.h - 34 : lerp(b.y + b.h / 2 - 4, b.y + b.h / 2 - 16, kk)) : lerp(b.y - 16, b.y - 46, kk);
              return <Sheet key={i} x={r2(sx)} y={r2(sy)} w={ph ? 18 : 20} h={ph ? 24 : 26} color={bi === 2 ? C.flow : C.ink} opacity={kk} />;
            })}
          </g>
        );
      })}
    </Stage>
  );
}

/* ------------------------------------------------------------------ 06 · copy */
const WAVE_LABEL: Record<number, string> = { 1: "+6 MO", 2: "+11 MO", 3: "+18 MO" };
export function CopyCascade({ p }: { p: number }) {
  const ph = usePhone();
  const { edges, origin, dist, parent } = CASCADE;
  const pts = CASCADE.pts.map(([x, y]) => (ph ? [r2(12 + (x - 90) * 0.58), r2(40 + (y - 70) * 0.98)] : [x, y + 20]) as [number, number]);
  const pd = (d: number) => 0.15 + d * 0.22;
  const ign = seg(p, 0, 0.15);
  const [ox, oy] = pts[origin];
  // outermost node of each wave, label pushed outward from the origin
  const front: Record<number, number> = {};
  dist.forEach((d, i) => {
    if (d < 1) return;
    const far = (j: number) => Math.hypot(pts[j][0] - ox, pts[j][1] - oy);
    if (front[d] === undefined || far(i) > far(front[d])) front[d] = i;
  });
  return (
    <Stage label="One town buys something new; neighbouring towns follow in waves at about 6, 11 and 18 months, copying the spec.">
      {edges.map(([a, b], i) => (
        <line key={i} x1={pts[a][0]} y1={pts[a][1]} x2={pts[b][0]} y2={pts[b][1]} stroke={C.line} strokeWidth={1} />
      ))}
      {pts.map((pt, i) => {
        const d = dist[i];
        if (d < 1) return null;
        const par = parent[i];
        const k = seg(p, pd(d) - 0.1, pd(d));
        if (k <= 0) return null;
        const [ax, ay] = pts[par];
        const x = lerp(ax, pt[0], k), y = lerp(ay, pt[1], k);
        return (
          <g key={`t${i}`}>
            <line x1={ax} y1={ay} x2={r2(x)} y2={r2(y)} stroke={C.flow} strokeWidth={1} />
            {k < 1 && <Sheet x={r2(x - 5)} y={r2(y - 7)} w={10} h={13} color={C.flow} strokeWidth={1} />}
          </g>
        );
      })}
      {pts.map(([x, y], i) => {
        const d = dist[i];
        if (i === origin) return null;
        const lit = d >= 1 && p >= pd(d);
        const u = d >= 1 ? seg(p, pd(d), pd(d) + 0.1) : 0;
        return (
          <g key={i}>
            {u > 0 && u < 1 && <circle cx={x} cy={y} r={r2(lerp(7, 22, u))} fill="none" stroke={C.flowB} strokeWidth={1} opacity={r2(0.6 * (1 - u))} />}
            <circle cx={x} cy={y} r={lit ? 5.5 : 3.5} fill={lit ? C.flowB : C.ghost} />
          </g>
        );
      })}
      <circle cx={ox} cy={oy} r={r2(lerp(3.5, 8, ign))} fill={ign > 0.05 ? C.flowB : C.ghost} />
      {ign > 0.3 && <Sheet x={ox + 12} y={oy - 36} w={16} h={20} color={C.flow} opacity={seg(p, 0.05, 0.12)} />}
      <g opacity={seg(p, 0.06, 0.14)}>
        <rect x={ox - (ph ? 62 : 50)} y={oy + 12} width={ph ? 124 : 100} height={ph ? 24 : 20} fill="#fff" />
        <T x={ox} y={oy + (ph ? 30 : 27)} textAnchor="middle">FIRST BUYER</T>
      </g>
      {Object.entries(WAVE_LABEL).map(([dd, lab]) => {
        const d = Number(dd), i = front[d];
        if (i === undefined) return null;
        const [x, y] = pts[i];
        const dx = x - ox, dy = y - oy, L = Math.hypot(dx, dy) || 1;
        const lx = x + (dx / L) * 12, ly = y + (dy / L) * 12;
        const anchor = dx > 20 ? "start" : dx < -20 ? "end" : "middle";
        return <Halo key={d} x={r2(lx)} y={r2(ly + (dy > 0 ? 14 : -4))} textAnchor={anchor} fill={C.flow} weight={500} opacity={seg(p, pd(d), pd(d) + 0.05)}>{lab}</Halo>;
      })}
    </Stage>
  );
}

/* ------------------------------------------------------------------ 07 · bid book */
const TERMS = ["P(TENDER)", "×", "P(WIN)", "×", "VALUE", "×", "MARGIN", "−", "BID COST"];
const SIG_LABEL: Record<SignalKey, string> = { CLIFF: "CLIFF", LOANS: "LOANS", CAP: "CAP", ELECTION: "ELECTION", COPY: "COPY" };
const PHONE_ROWS = [0, 1, 2, 4, 6]; // 3 positives + 2 negatives
/** Bubble sort as a list of adjacent swaps (slot j <-> j+1). */
function swapPlan(order: number[], ev: (i: number) => number) {
  const o = [...order];
  const swaps: number[] = [];
  for (let a = 0; a < o.length; a++) for (let j = 0; j < o.length - 1 - a; j++) if (ev(o[j]) < ev(o[j + 1])) { [o[j], o[j + 1]] = [o[j + 1], o[j]]; swaps.push(j); }
  return swaps;
}
export function BookSort({ p }: { p: number }) {
  const ph = usePhone();
  const rows = ph ? PHONE_ROWS.map((i) => BOOK_ROWS[i]) : BOOK_ROWS;
  const init = ph ? [1, 2, 4, 0, 3] : BOOK_SHUFFLE;
  const ev = (i: number) => rows[i].ev;
  const swaps = swapPlan(init, ev);
  const S = Math.max(1, swaps.length);
  const t = seg(p, 0.25, 0.7) * S;
  const done = Math.min(S, Math.floor(t));
  const frac = t - done;
  const order = [...init];
  for (let s = 0; s < done && s < swaps.length; s++) { const j = swaps[s]; [order[j], order[j + 1]] = [order[j + 1], order[j]]; }
  const curJ = done < swaps.length ? swaps[done] : -1;
  const flip = seg(p, 0.7, 0.8);
  const nPos = rows.filter((r) => r.ev > 0).length;
  const gapPx = (ph ? 30 : 36) * sm(seg(p, 0.7, 0.85));
  const rowH = ph ? 82 : 60, y0 = ph ? 26 : 130;
  const slotY = (s: number) => y0 + s * rowH + (s >= nPos ? gapPx : 0);
  const max = 182;
  const barX = ph ? 140 : 430, barW = ph ? 150 : 250;
  // formula chips (desktop only)
  const cw = 9;
  const widths = TERMS.map((tt) => (tt.length === 1 ? 24 : tt.length * cw + 22));
  const total = widths.reduce((a, b) => a + b, 0) + (TERMS.length - 1) * 4;
  let cx = 400 - total / 2;
  return (
    <Stage label="Alerts are ranked by expected value; the two with negative value drop below a don't-bid line.">
      {!ph && TERMS.map((tt, j) => {
        const x = cx;
        cx += widths[j] + 4;
        const at = (j / TERMS.length) * 0.25;
        const lighting = p >= at && p < 0.3;
        const lit = p >= at;
        if (tt.length === 1) return <T key={j} x={x + widths[j] / 2} y={56} textAnchor="middle" fill={lit ? C.ink : C.ghost} size={14}>{tt}</T>;
        return (
          <g key={j}>
            <rect x={x} y={36} width={widths[j]} height={28} fill={lighting ? C.ink : "#fff"} stroke={lit ? C.ink : C.ghost} strokeWidth={1} />
            <T x={x + widths[j] / 2} y={55} textAnchor="middle" fill={lighting ? "#fff" : lit ? C.ink : C.mute}>{tt}</T>
          </g>
        );
      })}
      <g opacity={flip}>
        <line x1={ph ? 8 : 40} x2={ph ? 392 : 760} y1={slotY(nPos) - (ph ? 18 : 16)} y2={slotY(nPos) - (ph ? 18 : 16)} stroke={C.stop} strokeWidth={1} strokeDasharray="5 4" />
        <T x={ph ? 392 : 760} y={slotY(nPos) - (ph ? 26 : 24)} textAnchor="end" fill={C.stop} weight={500}>{"⊘ DON'T BID"}</T>
      </g>
      {rows.map((r, i) => {
        const s = order.indexOf(i);
        let y = slotY(s), dx = 0, op = 1;
        if (curJ >= 0 && (s === curJ || s === curJ + 1)) {
          const e = easeInOut(frac);
          const bump = Math.sin(Math.PI * e);
          if (s === curJ) { y = lerp(slotY(curJ), slotY(curJ + 1), e); dx = 8 * bump; op = 1 - 0.65 * bump; } // moving down
          else { y = lerp(slotY(curJ + 1), slotY(curJ), e); dx = -8 * bump; } // moving up
        }
        const neg = r.ev < 0;
        const stopped = neg && flip > 0.5;
        const w = (Math.abs(r.ev) / max) * barW * sm(seg(p, 0.25, 0.7));
        const tagW = SIG_LABEL[r.signal].length * (ph ? 10 : 8.6) + 14;
        return (
          <g key={r.code} transform={`translate(${r2(dx)} ${r2(y)})`} opacity={r2(op)}>
            {stopped && <rect x={ph ? 4 : 36} y={-6} width={ph ? 392 : 728} height={ph ? 70 : 38} fill={C.stopW} />}
            <T x={ph ? 12 : 44} y={ph ? 18 : 19} fill={stopped ? C.stop : C.mute}>{stopped ? "⊘" : String(s + 1).padStart(2, "0")}</T>
            <T x={ph ? 48 : 84} y={ph ? 18 : 19} track={false} size={13} weight={500}>{r.code}</T>
            <rect x={ph ? 48 : 210} y={ph ? 32 : 3} width={tagW} height={ph ? 24 : 22} fill="none" stroke={stopped ? C.stop : C.line} strokeWidth={1} />
            <T x={(ph ? 48 : 210) + 7} y={ph ? 50 : 19} fill={stopped ? C.stop : C.ink2} size={11}>{SIG_LABEL[r.signal]}</T>
            <rect x={barX} y={ph ? 38 : 6} width={r2(w)} height={ph ? 14 : 16} fill={stopped ? "url(#hatch-stop)" : neg ? C.ghost : C.flowB} stroke={stopped ? C.stop : "none"} strokeWidth={1} />
            <T x={ph ? 392 : 760} y={ph ? 18 : 19} textAnchor="end" fill={neg ? (stopped ? C.stop : C.ink2) : C.ink} weight={500} track={false} size={13}>
              {neg ? `−€${Math.abs(r.ev)}K` : `€${r.ev}K ↓`}
            </T>
          </g>
        );
      })}
      {ph && <T x={200} y={548} textAnchor="middle" fill={C.ink2} size={11}>EV = P × P × VALUE × MARGIN − COST</T>}
    </Stage>
  );
}

/* ------------------------------------------------------------------ 08 · proof */
export function SealAndScore({ p, hash, frozen }: { p: number; hash: string; frozen: string }) {
  const ph = usePhone();
  const chars = Math.floor(64 * seg(p, 0, 0.3));
  const stamp = seg(p, 0.28, 0.35);
  const shrink = easeInOut(seg(p, 0.35, 0.45));
  const dotsIn = seg(p, 0.36, 0.42);
  const dotsFade = 1 - 0.8 * seg(p, 0.65, 0.72);
  const bars = seg(p, 0.66, 0.8);
  const hits = [1, 1, 0, 1, 1, 1, 0, 1];
  const G = ph
    ? { sheet: { x: 140, y: 30, w: 120, h: 150 }, seal: { x: 200, y: 105, r: 84 }, hashY: 230, lines: 4, per: 16, move: { x: -112, y: -36 }, axis: 340, ax0: 40, ax1: 360, barsY: 410, track: [16, 384] }
    : { sheet: { x: 300, y: 70, w: 200, h: 250 }, seal: { x: 400, y: 195, r: 120 }, hashY: 380, lines: 2, per: 32, move: { x: -290, y: -120 }, axis: 400, ax0: 140, ax1: 720, barsY: 470, track: [300, 680] };
  const sc = lerp(1, 0.5, shrink);
  const tx = G.move.x * shrink + G.seal.x * (1 - sc), ty = G.move.y * shrink + G.seal.y * (1 - sc);
  const step = (G.ax1 - G.ax0) / 7;
  return (
    <Stage label="A forecast is frozen and hashed before outcomes arrive; outcomes are then scored against a same-as-last-time baseline. Scores are pending the backtest.">
      <g transform={`translate(${r2(tx)} ${r2(ty)}) scale(${r2(sc)})`}>
        <Sheet x={G.sheet.x} y={G.sheet.y} w={G.sheet.w} h={G.sheet.h} color={C.ink} />
        <g opacity={1 - shrink}>
          {Array.from({ length: G.lines }, (_, row) => (
            <T key={row} x={G.seal.x} y={G.hashY + row * (ph ? 22 : 20)} textAnchor="middle" size={ph ? 11.5 : 13} track={false}>
              {hash.slice(row * G.per, row * G.per + Math.max(0, Math.min(G.per, chars - row * G.per)))}
            </T>
          ))}
        </g>
        {stamp > 0 && (
          <g opacity={stamp} transform={`translate(${G.seal.x} ${G.seal.y}) rotate(-8) scale(${r2(lerp(1.4, 1, easeOut(stamp)))})`}>
            <circle r={G.seal.r} fill="#fff" fillOpacity={0.88} stroke={C.ink} strokeWidth={1.5} />
            <circle r={G.seal.r - 9} fill="none" stroke={C.ink} strokeWidth={0.75} />
            <T x={0} y={-4} textAnchor="middle" weight={500} mono={false} size={16}>FROZEN</T>
            <T x={0} y={ph ? 20 : 18} textAnchor="middle" size={11}>{frozen}</T>
          </g>
        )}
      </g>
      <g opacity={dotsIn * dotsFade}>
        <line x1={G.ax0 - 20} x2={G.ax1 + 20} y1={G.axis} y2={G.axis} stroke={C.ink} strokeWidth={1} />
        {hits.map((_, i) => <line key={i} x1={r2(G.ax0 + i * step)} x2={r2(G.ax0 + i * step)} y1={G.axis - 10} y2={G.axis + 10} stroke={C.ink} strokeWidth={1} />)}
        {hits.map((h, i) => {
          const kk = easeInOut(seg(p, 0.42 + i * 0.026, 0.42 + i * 0.026 + 0.05));
          if (kk <= 0) return null;
          return <circle key={i} cx={r2(G.ax0 + i * step)} cy={r2(lerp(G.axis - 140, G.axis - 8, kk))} r={7} fill={h ? C.flowB : "#fff"} stroke={h ? "none" : C.ghost} strokeWidth={1.5} />;
        })}
      </g>
      <g opacity={bars}>
        {["SAME AS LAST TIME", "DRAWDOWN"].map((b, j) => (
          <g key={b}>
            <T x={G.track[0]} y={G.barsY + j * (ph ? 62 : 56)} fill={C.ink2} size={11}>{b}</T>
            <rect x={G.track[0]} y={G.barsY + 10 + j * (ph ? 62 : 56)} width={r2((G.track[1] - G.track[0] - 40) * bars)} height={16} fill="none" stroke={C.ghost} strokeDasharray="4 3" strokeWidth={1} />
            <T x={G.track[1]} y={G.barsY + 24 + j * (ph ? 62 : 56)} textAnchor="end" size={13}>—</T>
          </g>
        ))}
        <T x={G.track[1]} y={ph ? 548 : 616} textAnchor="end" fill={C.ink2} size={11}>PENDING BACKTEST</T>
      </g>
    </Stage>
  );
}
