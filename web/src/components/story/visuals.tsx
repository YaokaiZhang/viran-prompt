"use client";
import { Stage, T, C, useK } from "./Stage";
import { Sheet } from "@/components/shared/Sheet";
import { seg, sm, lerp, easeInOut, easeOut, easeDrain } from "@/lib/motion";
import { rungs, isFilled, profile } from "@/lib/vessel";
import { BOOK_ROWS, BOOK_SHUFFLE, CASCADE, CLIFF_AGG, type SignalKey } from "@/data/sim";
import { FACTS } from "@/data/facts";

/* ------------------------------------------------------------------ 01 */
const SPEC_LINES = [88, 70, 84, 60, 88, 76, 50, 82, 64];
export function LateTimeline({ p }: { p: number }) {
  const dotK = easeInOut(seg(p, 0.3, 0.55));
  const d = seg(p, 0.55, 1);
  const remaining = Math.round(35 * (1 - d));
  const ticksIn = seg(p, 0.48, 0.55);
  const locked = p > 0.95;
  return (
    <Stage label="A spec is written by others before the tender is published; a supplier arrives on publication day and has 35 days, counting down to zero.">
      {/* spec sheet */}
      <rect x={240} y={110} width={120} height={160} fill="#fff" stroke={C.ink} strokeWidth={1} />
      {SPEC_LINES.map((w, i) => {
        const k = seg(p, i * 0.045, i * 0.045 + 0.08);
        const y = 136 + i * 14;
        return (
          <g key={i}>
            <line x1={256} x2={256 + w} y1={y} y2={y} stroke={C.ghost} strokeWidth={1} />
            <line x1={256} x2={256 + w * k} y1={y} y2={y} stroke={C.ink} strokeWidth={1} />
          </g>
        );
      })}
      <T x={240} y={96} fill={C.ink2}>SPEC WRITTEN BY OTHERS</T>
      {locked && (
        <g transform="translate(338 92)" opacity={seg(p, 0.95, 1)}>
          <rect x={0} y={8} width={16} height={12} fill={C.ink} />
          <path d="M3 8V5a5 5 0 0 1 10 0v3" fill="none" stroke={C.ink} strokeWidth={1.5} />
        </g>
      )}
      {/* axis + marker */}
      <line x1={40} x2={760} y1={300} y2={300} stroke={C.ink} strokeWidth={1} />
      <line x1={520} x2={520} y1={110} y2={300} stroke={C.ink} strokeWidth={1} />
      <T x={526} y={120}>PUBLISHED</T>
      {/* countdown ticks */}
      {Array.from({ length: 35 }, (_, i) => (
        <line key={i} x1={530 + i * 6.5} x2={530 + i * 6.5} y1={316} y2={334}
          stroke={i < 8 ? C.stop : C.ink} strokeWidth={1.5} opacity={ticksIn * (i < remaining ? 1 : 0.0)} />
      ))}
      <g opacity={seg(p, 0.5, 0.58)}>
        <text x={760} y={420} textAnchor="end" fontFamily="var(--font-display)" fontWeight={500} fontSize={64} letterSpacing={-2} fill={remaining <= 8 ? C.stop : C.ink}>{remaining}</text>
        <T x={760} y={446} textAnchor="end" fill={C.ink2}>DAYS TO ANSWER</T>
      </g>
      {/* supplier */}
      <g opacity={seg(p, 0.3, 0.34)} transform={`translate(${lerp(780, 520, dotK)} 300)`}>
        <circle r={6} fill="#fff" stroke={C.ink} strokeWidth={1.5} />
        <T x={-12} y={-10} textAnchor="end">YOU</T>
      </g>
    </Stage>
  );
}

/* ------------------------------------------------------------------ 02 */
const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
export function ClockToPot({ p }: { p: number }) {
  const rs = rungs(24, 64, 372, 172);
  const vk = seg(p, 0.3, 0.45);
  const level = p < 0.6 ? 0.92 * easeOut(seg(p, 0.45, 0.6)) : 0.92 * (1 - 0.8 * easeDrain(seg(p, 0.6, 1)));
  const gridGone = seg(p, 0.25, 0.45);
  const drops = [0.7, 0.82, 0.94];
  const lands = [540, 630, 720];
  return (
    <Stage label="A calendar guess collapses into a pot of money: the pot fills, then drains, and each drain drops a tender onto the timeline.">
      {/* calendar */}
      {gridGone < 1 && MONTHS.map((m, i) => {
        const col = i % 4, row = Math.floor(i / 4);
        const x = 220 + col * 90, y = 64 + row * 70;
        const k = sm(seg(p, 0.25 + i * 0.012, 0.25 + i * 0.012 + 0.08));
        const s = 1 - k;
        return (
          <g key={m} opacity={s} transform={`translate(${x + 45} ${y + 35}) scale(${s}) translate(${-45} ${-35})`}>
            <rect x={0} y={0} width={90} height={70} fill="none" stroke={C.line} strokeWidth={1} />
            <T x={8} y={18} fill={m === "MAR" ? C.ink : C.mute}>{m}</T>
          </g>
        );
      })}
      {gridGone < 0.6 && (
        <g opacity={1 - seg(p, 0.22, 0.3)}>
          <ellipse cx={445} cy={99} rx={42} ry={30} fill="none" stroke={C.ink} strokeWidth={1.25} strokeDasharray="7 5" strokeDashoffset={p * 420}
            transform={`rotate(${Math.sin(p * 70) * 5} 445 99)`} />
          <T x={498} y={50}>CONTRACT ENDS?</T>
        </g>
      )}
      {/* vessel */}
      {vk > 0 && rs.map((r) => {
        const k = sm(seg(vk, (r.i / 24) * 0.5, (r.i / 24) * 0.5 + 0.5));
        const f = isFilled(r.t, level);
        const near = f && Math.abs(1 - r.t - level) < 0.09 && p < 0.6;
        const hw = r.r * k;
        return (
          <g key={r.i}>
            <line x1={400 - hw} x2={400 + hw} y1={r.y} y2={r.y} stroke={near ? C.flowB : f ? C.ink : C.line} strokeWidth={1} />
            {k > 0.95 && <><circle cx={400 - hw} cy={r.y} r={1.6} fill={f ? C.ink : C.ghost} /><circle cx={400 + hw} cy={r.y} r={1.6} fill={f ? C.ink : C.ghost} /></>}
          </g>
        );
      })}
      {vk > 0.6 && (() => {
        const r = profile(0.04) * 172;
        return (
          <g opacity={seg(p, 0.47, 0.52)}>
            <line x1={400 + r + 10} x2={400 + r + 40} y1={76} y2={76} stroke={C.ink} strokeWidth={1} />
            <T x={400 + r + 46} y={80}>DEADLINE</T>
          </g>
        );
      })()}
      {/* timeline */}
      <line x1={100} x2={760} y1={446} y2={446} stroke={C.ink} strokeWidth={1} opacity={seg(p, 0.55, 0.62)} />
      <T x={100} y={468} fill={C.ink2} opacity={seg(p, 0.55, 0.62)}>TENDERS</T>
      {drops.map((s, i) => {
        const k = easeInOut(seg(p, s - 0.1, s));
        if (k <= 0) return null;
        const x0 = 400, y0 = 384, x2 = lands[i], y2 = 414, cx = (x0 + x2) / 2, cy = 360;
        const x = (1 - k) ** 2 * x0 + 2 * (1 - k) * k * cx + k * k * x2;
        const y = (1 - k) ** 2 * y0 + 2 * (1 - k) * k * cy + k * k * y2;
        return (
          <g key={i}>
            <Sheet x={x - 12} y={y} w={24} h={30} color={k < 1 ? C.flow : C.ink} />
            {k >= 1 && <><line x1={x2} x2={x2} y1={446} y2={454} stroke={C.ink} strokeWidth={1} /><T x={x2} y={472} textAnchor="middle" fill={C.flow} size={14} weight={500}>↓</T></>}
          </g>
        );
      })}
    </Stage>
  );
}

/* ------------------------------------------------------------------ 03 */
export function CliffBars({ p }: { p: number }) {
  const base = 400, maxH = 250;
  const f = sm(seg(p, 0.6, 0.8));
  const drop = 24 * f;
  const x = (i: number) => 64 + i * 44;
  const xAug = x(8) + 37, xDec = x(12) + 37;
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
          <rect key={i} x={x(i)} y={b - h} width={30} height={h}
            fill={hatch ? "url(#hatch-stop)" : forecast ? "#fff" : C.flowB}
            stroke={hatch ? C.stop : forecast ? C.flow : "none"} strokeWidth={1} strokeDasharray={forecast ? "4 3" : undefined} />
        );
      })}
      {/* the edge */}
      <path d={`M40 ${base} H${xDec} V${base + drop} H770`} fill="none" stroke={C.ink} strokeWidth={1.5} />
      <line x1={xAug} x2={xAug} y1={96} y2={base} stroke={C.ink} strokeWidth={1} />
      <T x={xAug - 6} y={90} textAnchor="end">31 AUG</T>
      <line x1={xDec} x2={xDec} y1={96} y2={base + drop} stroke={C.stop} strokeWidth={2} />
      <T x={xDec + 6} y={76} fill={C.stop}>31 DEC</T>
      <T x={xDec + 6} y={92} fill={C.stop}>THE CLIFF</T>
      <line x1={x(12) - 7} x2={x(12) - 7} y1={base + 56} y2={base + 68} stroke={C.mute} strokeWidth={1} />
      <T x={x(12) - 14} y={base + 66} textAnchor="end" fill={C.ink2} size={10}>← DATA</T>
      <T x={x(12)} y={base + 66} fill={C.ink2} size={10}>FORECAST →</T>
      <T x={x(0)} y={base + 22} fill={C.ink2}>DEC 25</T>
      <T x={x(8) + 15} y={base + 22} textAnchor="middle" fill={C.ink2}>AUG 26</T>
      <T x={x(15) + 30} y={base + drop + 22} textAnchor="end" fill={C.ink2}>MAR 27</T>
      <g opacity={seg(p, 0.8, 0.9)}>
        <T x={xDec + 10} y={base - 74} fill={C.stop} weight={500}>⊘ STOP ALERTS</T>
        <T x={xDec + 10} y={base - 56} fill={C.stop} weight={500}>4 COUNTRIES</T>
      </g>
    </Stage>
  );
}

/* ------------------------------------------------------------------ 04 */
export function LoanToTenders({ p }: { p: number }) {
  const k = useK();
  const e = easeOut(seg(p, 0, 0.3));
  const st = easeOut(seg(p, 0.28, 0.34));
  const line = seg(p, 0.3, 0.4);
  const fill = seg(p, 0.38, 0.5);
  const xm = (m: number) => 80 + m * 21.5;
  const vr = rungs(14, 70, 222, 128);
  const sheetsAt = [7, 10, 14, 18, 22];
  const starts = [0.58, 0.66, 0.74, 0.82, 0.9];
  return (
    <Stage label="A real EIB loan to Tallinn, signed 23 December 2021, fills a pot; tenders follow 6 to 24 months later (illustrative timing).">
      <g opacity={e} transform={`translate(0 ${(1 - e) * 40})`}>
        <T x={60} y={48} fill={C.flow}>REAL · EIB PROJECT</T>
        <rect x={60} y={60} width={290} height={150} fill="#fff" stroke={C.ink} strokeWidth={1} />
        <T x={78} y={94} size={14} weight={500} track={false}>EIB {FACTS.eib.project}</T>
        <T x={78} y={122} size={10} track={false} fill={C.ink2}>{FACTS.eib.name.toUpperCase()}</T>
        <T x={78} y={160} size={22} weight={500} mono={false} track={false}>{FACTS.eib.amountLabel}</T>
        <T x={78} y={188} size={10} fill={C.ink2}>SIGNED {FACTS.eib.signed.toUpperCase()}</T>
        {st > 0 && (
          <g opacity={st} transform={`translate(290 176) rotate(-6) scale(${lerp(1.3, 1, st)})`}>
            <rect x={-46} y={-15} width={92} height={30} fill="#fff" stroke={C.ink} strokeWidth={2} />
            <T x={0} y={5} textAnchor="middle" weight={500}>SIGNED</T>
          </g>
        )}
      </g>
      {/* line to the pot */}
      <line x1={350} y1={135} x2={350 + 100 * line} y2={135} stroke={C.ink} strokeWidth={1} />
      {line > 0 && vr.map((r) => {
        const f = isFilled(r.t, fill);
        return <line key={r.i} x1={560 - r.r} x2={560 + r.r} y1={r.y} y2={r.y} stroke={f ? C.ink : C.line} strokeWidth={1} opacity={seg(p, 0.33, 0.4)} />;
      })}
      {line > 0 && <T x={560} y={252} textAnchor="middle" fill={C.ink2} opacity={seg(p, 0.45, 0.5)}>POT OPENS</T>}
      {/* timeline */}
      <g opacity={seg(p, 0.48, 0.56)}>
        <rect x={xm(6)} y={330} width={xm(24) - xm(6)} height={80} fill={C.flowW} opacity={seg(p, 0.5, 0.6)} />
        <line x1={60} x2={760} y1={410} y2={410} stroke={C.ink} strokeWidth={1} />
        <line x1={xm(0)} x2={xm(0)} y1={404} y2={416} stroke={C.ink} strokeWidth={1} />
        <T x={xm(0)} y={436}>{FACTS.eib.signedShort}</T>
        <T x={xm(6)} y={436} fill={C.flow}>+6 MO</T>
        <T x={xm(24)} y={436} textAnchor="end" fill={C.flow}>+24 MO</T>
      </g>
      {sheetsAt.map((m, i) => {
        const kk = easeOut(seg(p, starts[i], starts[i] + 0.07));
        if (kk <= 0) return null;
        return <Sheet key={i} x={xm(m) - 11} y={lerp(270, 380, kk)} w={22} h={28} color={kk < 1 ? C.flow : C.ink} opacity={seg(p, starts[i], starts[i] + 0.02)} />;
      })}
      <T x={760} y={470} textAnchor="end" fill={C.ink2} size={11 / k}>TENDERS IN THE EU JOURNAL</T>
    </Stage>
  );
}

/* ------------------------------------------------------------------ 05 */
export function CapGauge({ p }: { p: number }) {
  const v = seg(p, 0, 0.7);
  const cx = 400, cy = 196, r = 128;
  const a0 = 160, sweep = 220;
  const pt = (deg: number) => [Math.round((cx + r * Math.cos((deg * Math.PI) / 180)) * 100) / 100, Math.round((cy + r * Math.sin((deg * Math.PI) / 180)) * 100) / 100];
  const arc = (from: number, to: number) => {
    const [x1, y1] = pt(from), [x2, y2] = pt(to);
    return `M${x1} ${y1} A${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${x2} ${y2}`;
  };
  const hot = v > 0.9;
  const [nx, ny] = pt(a0 + sweep * v);
  const cur = 100 + 600 * 0.62 * v;
  const rule = seg(p, 0.7, 0.76);
  const br = seg(p, 0.74, 0.8);
  const pop = easeOut(seg(p, 0.8, 0.88));
  return (
    <Stage label="A framework contract's spending cap fills to 100% when only 62% of its calendar has passed, so the re-tender comes about seven months early (simulated).">
      <path d={arc(a0, a0 + sweep)} fill="none" stroke={C.line} strokeWidth={14} />
      {v > 0.002 && <path d={arc(a0, a0 + sweep * v)} fill="none" stroke={hot ? C.stop : C.flowB} strokeWidth={14} />}
      <line x1={cx} y1={cy} x2={lerp(cx, nx, 0.82)} y2={lerp(cy, ny, 0.82)} stroke={C.ink} strokeWidth={1.5} />
      <circle cx={cx} cy={cy} r={4} fill={C.ink} />
      <text x={cx} y={cy + 76} textAnchor="middle" fontFamily="var(--font-display)" fontWeight={500} fontSize={64} letterSpacing={-2.5} fill={hot ? C.stop : C.ink}>{Math.round(v * 100)}%</text>
      <T x={cx} y={cy + 98} textAnchor="middle" fill={C.ink2}>OF CAP SPENT</T>
      {/* calendar */}
      <line x1={100} x2={700} y1={390} y2={390} stroke={C.ink} strokeWidth={1} />
      <rect x={100} y={384} width={cur - 100} height={12} fill={C.wash} />
      <line x1={100} x2={100} y1={380} y2={400} stroke={C.ink} strokeWidth={1} />
      <line x1={700} x2={700} y1={380} y2={400} stroke={C.ink} strokeWidth={1} />
      <T x={100} y={420}>START</T>
      <T x={700} y={420} textAnchor="end">END DATE</T>
      <path d={`M${cur} 378 l-5 -8 h10 z`} fill={C.ink} />
      {rule > 0 && (
        <g>
          <line x1={472} x2={472} y1={310} y2={310 + 90 * rule} stroke={C.stop} strokeWidth={2} />
          <T x={462} y={330} textAnchor="end" fill={C.stop} opacity={rule} weight={500}>CAP EXHAUSTED</T>
        </g>
      )}
      {br > 0 && (
        <g opacity={br}>
          <path d="M472 432 v8 H700 v-8" fill="none" stroke={C.ink} strokeWidth={1} />
          <T x={586} y={462} textAnchor="middle" size={10}>+7 MO EARLIER THAN THE CALENDAR</T>
        </g>
      )}
      {pop > 0 && (
        <g transform={`translate(${492} ${336}) scale(${lerp(0.6, 1, pop)})`} opacity={pop}>
          <Sheet x={0} y={0} w={22} h={28} color={C.flow} />
          <T x={30} y={18} fill={C.flow} weight={500}>↓ RE-TENDER</T>
        </g>
      )}
    </Stage>
  );
}

/* ------------------------------------------------------------------ 06 */
const BLOCKS = [
  { x: 230, w: 110, h: 76, l1: "STUDIES &", l2: "ADVISERS", n: 1, fill: C.wash, stroke: C.ink2, s: 0.2, order: "FIRST" },
  { x: 360, w: 160, h: 116, l1: "MULTI-YEAR", l2: "INVESTMENT PLAN", n: 2, fill: C.wash, stroke: C.ink, s: 0.45, order: "THEN" },
  { x: 540, w: 210, h: 160, l1: "WORKS &", l2: "EQUIPMENT", n: 4, fill: C.flowW, stroke: C.flow, s: 0.7, order: "THEN" },
];
export function ElectionOrder({ p }: { p: number }) {
  const b1 = easeInOut(seg(p, 0, 0.1)), b2 = easeInOut(seg(p, 0.08, 0.18));
  return (
    <Stage label="After the March 2026 French municipal elections, new councils buy in order: studies and advisers first, then the multi-year investment plan, then works.">
      {/* ballots */}
      {[b1, b2].map((k, i) => (
        <g key={i} opacity={k < 1 ? 1 : 0}>
          <rect x={86 + i * 16} y={lerp(70, 160, k)} width={22} height={28} fill="#fff" stroke={C.ink} strokeWidth={1} />
          <path d={`M${91 + i * 16} ${lerp(70, 160, k) + 14} l4 4 l8 -9`} fill="none" stroke={C.ink} strokeWidth={1.25} />
        </g>
      ))}
      <rect x={60} y={190} width={110} height={80} fill="#fff" stroke={C.ink} strokeWidth={1} />
      <line x1={92} x2={138} y1={190} y2={190} stroke="#fff" strokeWidth={3} />
      <line x1={92} x2={138} y1={196} y2={196} stroke={C.ink} strokeWidth={1} />
      <T x={60} y={296} opacity={b1 >= 1 ? 1 : 0.25}>15 MAR</T>
      <T x={170} y={296} textAnchor="end" opacity={b2 >= 1 ? 1 : 0.25}>22 MAR</T>
      <T x={60} y={316} fill={C.ink2} size={10}>2026</T>
      {/* track */}
      <line x1={220} x2={770} y1={400} y2={400} stroke={C.ink} strokeWidth={1} />
      {BLOCKS.map((b, bi) => {
        const k = easeOut(seg(p, b.s, b.s + 0.15));
        if (k <= 0) return null;
        const x = lerp(b.x - 80, b.x, k);
        const top = 400 - b.h;
        const locked = k >= 0.999;
        return (
          <g key={bi}>
            <g opacity={k}>
              <rect x={x} y={top} width={b.w} height={b.h} fill={b.fill} stroke={b.stroke} strokeWidth={1} />
              {locked && <line x1={x} x2={x + b.w} y1={top} y2={top} stroke={C.ink} strokeWidth={2} />}
              <T x={x + 10} y={top + 22} size={10}>{b.l1}</T>
              <T x={x + 10} y={top + 38} size={10}>{b.l2}</T>
              <T x={x + b.w / 2} y={424} textAnchor="middle" fill={C.ink2}>{b.order}</T>
            </g>
            {Array.from({ length: b.n }, (_, i) => {
              const s0 = b.s + 0.15 + i * 0.025;
              const kk = easeOut(seg(p, s0, s0 + 0.06));
              if (kk <= 0) return null;
              return <Sheet key={i} x={b.x + 10 + i * 24} y={lerp(top - 14, top - 40, kk)} w={16} h={20} color={bi === 2 ? C.flow : C.ink} opacity={kk} />;
            })}
          </g>
        );
      })}
    </Stage>
  );
}

/* ------------------------------------------------------------------ 07 */
const WAVE_LABEL: Record<number, string> = { 1: "+6 MO", 2: "+11 MO", 4: "+18 MO" };
const WAVE_FRONT: Record<number, number> = (() => {
  const out: Record<number, number> = {};
  CASCADE.dist.forEach((d, i) => {
    if (d < 1) return;
    const cur = out[d];
    if (cur === undefined || CASCADE.pts[i][0] > CASCADE.pts[cur][0]) out[d] = i;
  });
  return out;
})();
export function CopyCascade({ p }: { p: number }) {
  const { pts, edges, origin, dist, parent } = CASCADE;
  const pd = (d: number) => 0.15 + d * 0.18;
  const ign = seg(p, 0, 0.15);
  const [ox, oy] = pts[origin];
  return (
    <Stage label="One town buys something new; neighbouring towns follow in waves at about 6, 11 and 18 months, copying the spec.">
      {edges.map(([a, b], i) => (
        <line key={i} x1={pts[a][0]} y1={pts[a][1]} x2={pts[b][0]} y2={pts[b][1]} stroke={C.line} strokeWidth={1} />
      ))}
      {/* tree edges light as the spec travels */}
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
            <line x1={ax} y1={ay} x2={x} y2={y} stroke={C.flow} strokeWidth={1} />
            {k < 1 && <Sheet x={x - 5} y={y - 7} w={10} h={13} color={C.flow} strokeWidth={1} />}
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
            {u > 0 && u < 1 && <circle cx={x} cy={y} r={lerp(7, 22, u)} fill="none" stroke={C.flowB} strokeWidth={1} opacity={0.6 * (1 - u)} />}
            <circle cx={x} cy={y} r={lit ? 5 : 3.5} fill={lit ? C.flowB : C.ghost} />
          </g>
        );
      })}
      <circle cx={ox} cy={oy} r={lerp(3.5, 7, ign)} fill={ign > 0.05 ? C.flowB : C.ghost} />
      {ign > 0.3 && <Sheet x={ox + 12} y={oy - 34} w={16} h={20} color={C.flow} opacity={seg(p, 0.05, 0.12)} />}
      <T x={ox} y={oy + 26} textAnchor="middle" opacity={seg(p, 0.06, 0.14)} stroke="#fff" strokeWidth={5} paintOrder="stroke">FIRST BUYER</T>
      {Object.entries(WAVE_LABEL).map(([d, lab]) => {
        const i = WAVE_FRONT[Number(d)];
        if (i === undefined) return null;
        const [x, y] = pts[i];
        return <T key={d} x={x + 10} y={y - 12} fill={C.flow} weight={500} stroke="#fff" strokeWidth={5} paintOrder="stroke" opacity={seg(p, pd(Number(d)), pd(Number(d)) + 0.05)}>{lab}</T>;
      })}
      <T x={40} y={470} fill={C.ink2}>NO PURCHASE HISTORY NEEDED</T>
    </Stage>
  );
}

/* ------------------------------------------------------------------ 08 */
const TERMS = ["P(TENDER)", "×", "P(WIN)", "×", "VALUE", "×", "MARGIN", "−", "BID COST"];
const SIG_LABEL: Record<SignalKey, string> = { CLIFF: "CLIFF", LOANS: "LOANS", CAP: "CAP", ELECTION: "ELECTION", COPY: "COPY", BOOK: "BOOK" };
export function BookSort({ p }: { p: number }) {
  const k = useK();
  const cw = 9 * k;
  const widths = TERMS.map((t) => (t.length === 1 ? 22 * k : t.length * cw + 18));
  const total = widths.reduce((a, b) => a + b, 0) + (TERMS.length - 1) * 4;
  let cx = 400 - total / 2;
  const sortK = easeInOut(seg(p, 0.25, 0.7));
  const flip = seg(p, 0.7, 0.8);
  const gap = 28 * sm(seg(p, 0.7, 0.85));
  const order = BOOK_ROWS.map((r, i) => ({ ...r, i })).sort((a, b) => b.ev - a.ev);
  const finalSlot = new Map(order.map((r, s) => [r.i, s]));
  const initSlot = new Map(BOOK_SHUFFLE.map((ri, s) => [ri, s]));
  const slotY = (s: number, withGap: boolean) => 96 + s * 44 + (withGap && s >= 5 ? gap : 0);
  const max = 182;
  return (
    <Stage label="Alerts are ranked by expected value; the two with negative value drop below a don't-bid line.">
      {TERMS.map((t, j) => {
        const x = cx;
        cx += widths[j] + 4;
        const lit = p >= (j / TERMS.length) * 0.25;
        if (t.length === 1) return <T key={j} x={x + widths[j] / 2} y={44} textAnchor="middle" fill={lit ? C.ink : C.ghost} size={13}>{t}</T>;
        return (
          <g key={j}>
            <rect x={x} y={26} width={widths[j]} height={26} fill={lit ? C.ink : "#fff"} stroke={lit ? C.ink : C.ghost} strokeWidth={1} />
            <T x={x + widths[j] / 2} y={43} textAnchor="middle" fill={lit ? "#fff" : C.mute}>{t}</T>
          </g>
        );
      })}
      <g opacity={flip}>
        <line x1={40} x2={760} y1={slotY(5, true) - 14} y2={slotY(5, true) - 14} stroke={C.stop} strokeWidth={1} strokeDasharray="5 4" />
        <T x={760} y={slotY(5, true) - 20} textAnchor="end" fill={C.stop} weight={500}>{"⊘ DON'T BID"}</T>
      </g>
      {BOOK_ROWS.map((r, i) => {
        const y = lerp(slotY(initSlot.get(i) ?? i, false), slotY(finalSlot.get(i) ?? i, true), sortK);
        const neg = r.ev < 0;
        const stopped = neg && flip > 0.5;
        const w = (Math.abs(r.ev) / max) * 250 * sm(seg(p, 0.25, 0.7));
        const rank = (finalSlot.get(i) ?? i) + 1;
        return (
          <g key={r.code} transform={`translate(0 ${y})`}>
            {stopped && <rect x={36} y={-4} width={728} height={32} fill={C.stopW} />}
            <T x={44} y={17} fill={C.mute}>{stopped ? "⊘" : String(rank).padStart(2, "0")}</T>
            <T x={80} y={17} track={false} size={12} weight={500}>{r.code}</T>
            <rect x={196} y={3} width={SIG_LABEL[r.signal].length * 7.2 * k + 14} height={20} fill="none" stroke={stopped ? C.stop : C.line} strokeWidth={1} />
            <T x={204} y={17} fill={stopped ? C.stop : C.ink2} size={10}>{SIG_LABEL[r.signal]}</T>
            {r.wildcard && (
              <g opacity={seg(p, 0.75, 0.85)}>
                <T x={300} y={17} fill={C.flow} size={9}>{r.wildcard}</T>
              </g>
            )}
            <rect x={420} y={6} width={w} height={14} fill={stopped ? "url(#hatch-stop)" : neg ? C.ghost : C.flowB} stroke={stopped ? C.stop : "none"} strokeWidth={1} />
            <T x={760} y={18} textAnchor="end" fill={neg ? (stopped ? C.stop : C.ink2) : C.ink} weight={500} track={false} size={12}>
              {neg ? `−€${Math.abs(r.ev)}K` : `€${r.ev}K ↓`}
            </T>
          </g>
        );
      })}
    </Stage>
  );
}

/* ------------------------------------------------------------------ 09 */
export function SealAndScore({ p, hash, frozen }: { p: number; hash: string; frozen: string }) {
  const chars = Math.floor(64 * seg(p, 0, 0.3));
  const stamp = seg(p, 0.28, 0.35);
  const hits = [1, 1, 0, 1, 1, 1, 0, 1];
  const bars = seg(p, 0.65, 0.8);
  const k = useK();
  return (
    <Stage label="A forecast is frozen and hashed before outcomes arrive; outcomes are then scored against a same-as-last-time baseline. Scores are pending the backtest.">
      <Sheet x={60} y={40} w={110} h={140} color={C.ink} />
      {[0, 1].map((row) => (
        <T key={row} x={40} y={224 + row * 18} size={11} track={false} fill={C.ink}>
          {hash.slice(row * 32, row * 32 + Math.max(0, Math.min(32, chars - row * 32)))}
        </T>
      ))}
      <T x={40} y={276} fill={C.ink2} opacity={seg(p, 0.25, 0.3)}>SHA-256</T>
      {stamp > 0 && (
        <g opacity={stamp} transform={`translate(115 110) rotate(-8) scale(${lerp(1.4, 1, easeOut(stamp))})`}>
          <circle r={62} fill="#fff" fillOpacity={0.85} stroke={C.ink} strokeWidth={1.5} />
          <circle r={54} fill="none" stroke={C.ink} strokeWidth={0.75} />
          <T x={0} y={-4} textAnchor="middle" weight={500} mono={false} size={13}>FROZEN</T>
          <T x={0} y={14} textAnchor="middle" size={9}>{frozen}</T>
        </g>
      )}
      {/* outcomes on forecast ticks */}
      <g opacity={seg(p, 0.33, 0.38)}>
        <T x={340} y={40} fill={C.ink2}>OUTCOMES</T>
        <line x1={340} x2={760} y1={150} y2={150} stroke={C.ink} strokeWidth={1} />
        <T x={340} y={178} fill={C.ink2}>FORECASTS</T>
        {hits.map((_, i) => <line key={i} x1={370 + i * 52} x2={370 + i * 52} y1={140} y2={160} stroke={C.ink} strokeWidth={1} />)}
      </g>
      {hits.map((h, i) => {
        const kk = easeInOut(seg(p, 0.36 + i * 0.033, 0.36 + i * 0.033 + 0.06));
        if (kk <= 0) return null;
        return <circle key={i} cx={370 + i * 52} cy={lerp(60, 142, kk)} r={6} fill={h ? C.flowB : "#fff"} stroke={h ? "none" : C.ghost} strokeWidth={1.5} />;
      })}
      {/* pending scores */}
      <g opacity={bars}>
        {[
          { y: 230, title: "BRIER SKILL" },
          { y: 330, title: "NEW BUYER × CATEGORY LIFT" },
        ].map((g) => (
          <g key={g.title}>
            <T x={340} y={g.y}>{g.title}</T>
            {["BASELINE", "DRAWDOWN"].map((b, j) => (
              <g key={b}>
                <T x={340} y={g.y + 28 + j * 28} fill={C.ink2} size={10}>{b}</T>
                <rect x={470} y={g.y + 16 + j * 28} width={230 * bars} height={16} fill="none" stroke={j ? C.ink : C.ghost} strokeDasharray="4 3" strokeWidth={1} />
                <T x={760} y={g.y + 29 + j * 28} textAnchor="end" size={12}>—</T>
              </g>
            ))}
          </g>
        ))}
        <T x={760} y={460} textAnchor="end" fill={C.ink2} size={11 / Math.max(1, k * 0.8)}>PENDING BACKTEST</T>
      </g>
    </Stage>
  );
}

