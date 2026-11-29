"use client";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Stage, T, C, usePhone } from "./Stage";
import { seg, sm, lerp, easeInOut, easeOut, eur } from "@/lib/motion";
import type { Case, Evidence, Stop } from "@/data/real";
import { fmtChance, fmtDate, fmtWindow, fmtWindowShort, type Scored } from "@/lib/real";
import { useLoopClock, useReducedMotion } from "@/lib/hooks";
import type { Clock } from "./Chapter";

const r2 = (v: number) => Math.round(v * 100) / 100;

/**
 * Time for an SVG visual. It plays once from 0 when its chapter first comes into view, then holds on
 * `still` (the finished frame) for good, also when the chapter scrolls out and back in.
 * Reduced motion: the finished frame straight away. (`loop` is kept for the callers' timings.)
 */
export function useT(c: Clock, loop: number, still: number) {
  void loop;
  const reduced = useReducedMotion();
  const done = useRef(false);
  useLoopClock(c.active && !reduced && !done.current, c.t0, still); // re-renders every frame while playing
  if (reduced || done.current || !c.active) return still;
  // elapsed time read directly: the clock's first value is `still`, which would end the play at once
  const t = Math.max(0, (performance.now() - c.t0) / 1000);
  if (t >= still) { done.current = true; return still; }
  return t;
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
            <T x={x0} y={ph ? y - 8 : y + 18} size={ph ? 10 : 15} mono={false} track={false} fill={b.tone === "mute" ? C.ink2 : C.ink}>{b.label}</T>
            <rect x={bx} y={y} width={r2(w)} height={26} fill={b.tone === "flow" ? C.flowW : b.tone === "ink" ? C.wash : "#fff"} stroke={col} strokeWidth={1.2} strokeDasharray={b.dashed ? "4 3" : undefined} />
            <T x={r2(bx + w + 10)} y={y + 19} size={ph ? 12 : 17} weight={500} fill={col} opacity={k}>{b.text}</T>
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
        <T x={x0} y={ph ? 34 : 44} size={ph ? 12 : 15} weight={500} mono={false} track={false}>{ph ? "EU-funded share of tenders" : "Share of EU tenders paid with EU money, per quarter"}</T>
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
              {q.partial && partialLabel && h > 0 && <T x={r2(x0 + i * bw + bw)} y={base + 18} textAnchor="end" size={11} weight={500} fill={C.ink}>{partialLabel}</T>}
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
                <T x={r2(px)} y={r2(y(peak.share ?? 0) - 38)} textAnchor="end" size={13} weight={500} fill={C.flow}>{`PEAK ${fmtPct(peak.share ?? 0, 0)} · EARLY ${peak.q.slice(0, 4)}`}</T>
              </>
            );
          })()}
        </g>
        {chips.map((c, i) => {
          const cw = ph ? 368 : 340, cx = ph ? x0 : x0 + i * (cw + 12), cy = ph ? base + 36 + i * 44 : base + 44;
          return (
            <g key={i} opacity={easeOut(seg(t, 4.4 + i * 0.4, 5.0 + i * 0.4))}>
              <rect x={cx} y={cy} width={cw} height={ph ? 38 : 80} fill={C.wash} stroke={C.ink} strokeWidth={1} />
              <T x={cx + 14} y={cy + (ph ? 25 : 38)} size={ph ? 14 : 30} weight={500} mono={false} track={false}>{c.v}</T>
              <T x={cx + (ph ? 80 : 14)} y={cy + (ph ? 24 : 62)} size={12} fill={C.ink2}>{c.k}</T>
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
        <T x={x0} y={ph ? 34 : 44} size={ph ? 12 : 15} weight={500} mono={false} track={false}>{ph ? "Grants with a matching tender" : "Grants that got a matching tender"}</T>
        <T x={x0} y={ph ? 58 : 70} size={11} fill={C.ink2}>{ph ? "REAL · PL GRANTS 2021–23" : "REAL · POLISH GOVERNMENT GRANTS 2021–23 · POLAND'S TENDER PORTAL"}</T>
        <Bars t={t} bars={bars} max={1} y0={ph ? 110 : 120} rowH={ph ? 58 : 62} labelW={230} ph={ph} />
        <g opacity={easeOut(seg(t, 4.2, 4.9))}>
          <line x1={x0} x2={x1} y1={ph ? 450 : 470} y2={ph ? 450 : 470} stroke={C.ink} />
          {foot.map((f, i) => <T key={i} x={x0} y={(ph ? 474 : 498) + i * 24} size={i === 0 ? 14 : 12} fill={i === 0 ? C.flow : C.ink2} weight={i === 0 ? 500 : 400}>{f}</T>)}
        </g>
      </g>
    </Stage>
  );
}

/* ================================================================== stand-out visuals (real data only) */
const ease = (t: number, a: number, b: number) => easeOut(seg(t, a, b));
const pc0 = (v: number) => `${Math.round(v * 100)}%`;
const M2 = (v: number) => (v >= 1e6 ? `${(v / 1e6).toFixed(2)}M` : `${Math.round(v / 1e3)}k`);

/* ------------------------------------------------------------------ 02 · the data we added: one square = the organisers' whole dataset */
export type RecordPart = { label: string; n: number; fill: string; opacity?: number };
export function RecordScale({ clock, dataset, parts, ratio, foot }: { clock: Clock; dataset: number; parts: RecordPart[]; ratio: number; foot?: string }) {
  const t = useT(clock, 10, 8);
  const fade = 1 - seg(t, 9.3, 9.9);
  const sq = 38, gap = 8, cols = 10, gx0 = 300, gy0 = 110;
  // whole squares only: each source rounded to whole datasets
  const cells: { fill: string; opacity: number }[] = [];
  parts.forEach((p) => { for (let i = 0; i < Math.max(1, Math.round(p.n / dataset)); i++) cells.push({ fill: p.fill, opacity: p.opacity ?? 1 }); });
  const shown = Math.floor(cells.length * easeInOut(seg(t, 1.4, 5)));
  const kDs = ease(t, 0.3, 1.1);
  return (
    <Stage label={`The organisers gave ${dataset.toLocaleString("en")} notices, one square. We added ${parts.map((p) => `${p.label} ${M2(p.n)}`).join(" and ")}: ${ratio} times as many.`}>
      <g opacity={fade}>
        <g opacity={kDs}>
          <rect x={40} y={gy0} width={sq} height={sq} fill={C.ink} />
          <T x={40} y={gy0 + 72} size={15} weight={500} mono={false} track={false}>The organisers&apos; data</T>
          <T x={40} y={gy0 + 96} size={15} mono={false} track={false} fill={C.ink2}>{`${dataset.toLocaleString("en")} notices = 1 square`}</T>
        </g>
        {cells.map((c, i) => {
          const x = gx0 + (i % cols) * (sq + gap), y = gy0 + Math.floor(i / cols) * (sq + gap);
          return <rect key={i} x={x} y={y} width={sq} height={sq} fill={i < shown ? c.fill : C.wash} opacity={i < shown ? c.opacity : 1} />;
        })}
        <g opacity={ease(t, 5, 5.8)}>
          <text x={40} y={470} fontFamily="var(--font-display)" fontWeight={500} fontSize={120} letterSpacing={-5} fill={C.flow}>{`${ratio}×`}</text>
          <T x={44} y={504} size={15} weight={500} mono={false} track={false} fill={C.flow}>the organisers&apos; dataset</T>
        </g>
        {foot && <T x={gx0} y={534 + parts.length * 30 + 8} size={15} mono={false} track={false} fill={C.ink2} opacity={ease(t, 4.4, 5)}>{foot}</T>}
        {parts.map((p, i) => (
          <g key={p.label} opacity={ease(t, 1.6 + i * 1.1, 2.2 + i * 1.1)}>
            <rect x={gx0} y={520 + i * 30} width={16} height={16} fill={p.fill} opacity={p.opacity ?? 1} />
            <T x={gx0 + 28} y={534 + i * 30} size={16} weight={500} mono={false} track={false}>{M2(p.n)}</T>
            <T x={gx0 + 96} y={534 + i * 30} size={16} mono={false} track={false} fill={C.ink2}>{p.label}</T>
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

/* ------------------------------------------------------------------ 03 · the test: top 100 picks came true (3-month window, horizon.json) + how far ahead + 1 hit, 1 false alarm, 1 miss */
export type MethodBar = { label: string; v: number; ours?: boolean; text?: string };
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const ymLabel = (ym: string) => `${MON[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`;
const addMonths = (ym: string, k: number) => { const i = Number(ym.slice(0, 4)) * 12 + Number(ym.slice(5, 7)) - 1 + k; return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`; };
const said = (p: number | null) => (p == null ? "—" : p >= 0.5 ? "likely" : p >= 0.2 ? "possible" : "unlikely");
export function BlindTest({ clock, ahead, cases, counts, info, tune, tuneLead }: {
  clock: Clock; ahead: { months: number; of100: number }[]; cases: Case[]; counts: string; info: string; tune: Tune[]; tuneLead: number;
}) {
  const t = useT(clock, 12, 10);
  const fade = 1 - seg(t, 11.3, 11.9);
  const OUT: Record<Case["outcome"], { tag: string; cls: string }> = {
    hit: { tag: "Hit", cls: "border-flow bg-flow text-paper" },
    false_alarm: { tag: "False alarm", cls: "border-stop text-stop" },
    missed: { tag: "Miss", cls: "border-ink text-ink" },
  };
  return (
    <div className="absolute inset-0 flex flex-col justify-center gap-7" style={{ opacity: fade }}>
      <div style={{ opacity: ease(t, 1.2, 1.8) }} role="group" aria-label={`How far ahead: ${ahead.map((a) => `${a.months} months, ${a.of100} of 100`).join("; ")}.`}>
        <p className="flex items-center gap-2 border-b border-ink pb-2 text-[15px] text-ink-2">How far ahead · of our top 100 picks each month, came true <Info text={info} label="How we tested" align="left" /></p>
        <div className="mt-3 grid" style={{ gridTemplateColumns: `repeat(${ahead.length}, minmax(0, 1fr))` }}>
          {ahead.map((a) => (
            <div key={a.months}>
              <p className="font-[family-name:var(--font-display)] text-[48px] leading-none font-medium tracking-[-0.03em] text-flow tabular-nums">{a.of100}</p>
              <p className="mt-1 text-[15px] text-ink-2">{a.months} months ahead</p>
            </div>
          ))}
        </div>
      </div>
      <div style={{ opacity: ease(t, 3.6, 4.2) }}>
        <p className="flex justify-between border-b border-ink pb-2 text-[15px] text-ink-2"><span>Real cases</span><span>{counts}</span></p>
        <ol>
          {cases.map((c) => {
            const o = OUT[c.outcome];
            const w = c.predicted_window?.from;
            const early = c.lead_days != null ? Math.round(c.lead_days / 30.44) : null;
            return (
              <li key={c.id} className="grid grid-cols-[104px_minmax(0,1fr)_390px_76px] items-center gap-4 border-b border-line py-2.5">
                <span className={`w-fit border px-2 py-0.5 text-[13px] font-medium whitespace-nowrap ${o.cls}`}>{o.tag}</span>
                <span className="min-w-0">
                  <span className="block truncate text-[15px] font-medium" title={c.buyer}>{c.buyer}</span>
                  <span className="block truncate text-[13px] text-ink-2">{c.cpv_label}</span>
                </span>
                <span className="text-[15px] leading-snug">
                  {c.outcome === "hit" && c.signal && c.tender && <>Notice {fmtDate(c.signal.date)} → tender {fmtDate(c.tender.date)}{early ? <span className="block text-flow">{early} months early</span> : null}</>}
                  {c.outcome === "false_alarm" && w && <>We said {said(c.probability)} for {ymLabel(w)} <span className="text-stop">→ none by {ymLabel(addMonths(w, 3))}</span></>}
                  {c.outcome === "missed" && c.tender && <>We said {said(c.probability)} <span className="text-ink-2">→ tender came {fmtDate(c.tender.date)}</span></>}
                </span>
                <span className="flex flex-col items-end gap-0.5 text-[13px] whitespace-nowrap">
                  {c.signal?.url && <a href={c.signal.url} target="_blank" rel="noreferrer" className="underline underline-offset-4 hover:text-ink-2">Notice ↗</a>}
                  {c.tender?.url && <a href={c.tender.url} target="_blank" rel="noreferrer" className="underline underline-offset-4 hover:text-ink-2">Tender ↗</a>}
                  {c.outcome === "false_alarm" && <a href={`/ledger/${c.buyer_slug}`} className="underline underline-offset-4 hover:text-ink-2">Buyer ↗</a>}
                </span>
              </li>
            );
          })}
        </ol>
      </div>
      <div style={{ opacity: ease(t, 5.4, 6) }}><TuneLine tune={tune} lead={tuneLead} /></div>
    </div>
  );
}

/* ------------------------------------------------------------------ 03 · choose your list: precision vs coverage (horizon.json topk) */
export type ListPoint = { k: number; right: number };
/** right share at list size k, interpolated on log(k) between the measured sizes */
function rightAt(pts: ListPoint[], k: number) {
  if (k <= pts[0].k) return pts[0].right;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    if (k <= b.k) return lerp(a.right, b.right, (Math.log(k) - Math.log(a.k)) / (Math.log(b.k) - Math.log(a.k)));
  }
  return pts[pts.length - 1].right;
}
export function ListDial({ clock, pts, lead, info }: { clock: Clock; pts: ListPoint[]; lead: number; info: string }) {
  const t = useT(clock, 12, 11);
  const [pick, setPick] = useState<number | null>(null); // index chosen by the viewer, after the play
  const k0 = pts[0].k, k1 = pts[pts.length - 1].k;
  const auto = Math.exp(lerp(Math.log(k0), Math.log(k1), easeInOut(seg(t, 7, 10.5))));
  const k = pick !== null ? pts[pick].k : Math.round(auto);
  const right = rightAt(pts, k);
  const hits = Math.round(k * right), alarms = k - hits;
  const base = Math.round(k0 * pts[0].right);
  const times = Math.round(hits / base);
  const w = (k / k1) * 100;
  const n = (v: number) => v.toLocaleString("en");
  const appear = ease(t, 0.4, 1);
  return (
    <div className="absolute inset-0 flex flex-col justify-center gap-8" style={{ opacity: appear }}>
      <p className="flex items-center gap-2 border-b border-ink pb-2 text-[15px] text-ink-2">
        You choose the list · picks for each month, {lead} months ahead <Info text={info} label="How we tested" align="left" />
      </p>
      <div className="grid grid-cols-3 gap-6" aria-live="polite">
        <div>
          <p className="text-[15px] text-ink-2">Your list</p>
          <p className="font-[family-name:var(--font-display)] text-[56px] leading-none font-medium tracking-[-0.03em] tabular-nums">{n(k)}</p>
          <p className="mt-1 text-[15px] text-ink-2">picks a month</p>
        </div>
        <div>
          <p className="text-[15px] text-ink-2">Came true</p>
          <p className="font-[family-name:var(--font-display)] text-[56px] leading-none font-medium tracking-[-0.03em] text-flow tabular-nums">{n(hits)}</p>
          <p className="mt-1 text-[15px] text-flow">{Math.round(right * 100)} in 100 right{times > 1 ? ` · ${times}× as many` : ""}</p>
        </div>
        <div>
          <p className="text-[15px] text-ink-2">False alarms</p>
          <p className="font-[family-name:var(--font-display)] text-[56px] leading-none font-medium tracking-[-0.03em] text-stop tabular-nums">{n(alarms)}</p>
          <p className="mt-1 text-[15px] text-ink-2">{100 - Math.round(right * 100)} in 100</p>
        </div>
      </div>
      <div>
        <div className="relative h-12 w-full bg-wash" role="img" aria-label={`${n(k)} picks: ${n(hits)} came true, ${n(alarms)} false alarms.`}>
          <div className="absolute inset-y-0 left-0 flex" style={{ width: `${w}%` }}>
            <div className="h-full bg-flow" style={{ width: `${right * 100}%` }} />
            <div className="h-full bg-stop" style={{ width: `${(1 - right) * 100}%` }} />
          </div>
        </div>
        <div className="relative mt-2 h-10">
          {pts.map((p, i) => {
            const on = p.k === k;
            return (
              <button key={p.k} type="button" onClick={() => setPick(i)} disabled={t < 11}
                className={`absolute -translate-x-1/2 text-[14px] tabular-nums underline-offset-4 ${on ? "font-medium text-ink underline" : "text-ink-2 hover:text-ink"} ${i === 0 ? "translate-x-0" : ""} ${i === pts.length - 1 ? "-translate-x-full" : ""}`}
                style={{ left: `${(p.k / k1) * 100}%` }}>{n(p.k)}</button>
            );
          })}
        </div>
        <div className="flex justify-between text-[15px]">
          <span className="text-ink">← Short list: fewer false alarms</span>
          <span className="text-ink">Long list: more tenders found →</span>
        </div>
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
    { found: true, head: "✓ Helped", rows: rows.filter((r) => r.found) },
    { found: false, head: "✕ Didn't help", rows: rows.filter((r) => !r.found) },
  ];
  let n = 0;
  return (
    <div className="absolute inset-0 flex flex-col justify-center gap-10" style={{ opacity: fade }}
      role="img" aria-label={groups.map((g) => `${g.head}: ${g.rows.map((r) => `${r.label} (${r.metric})`).join(", ")}`).join(". ")}>
      {groups.map((g) => (
        <div key={g.head}>
          <p className={`flex justify-between border-b pb-2 text-[15px] ${g.found ? "border-flow text-flow" : "border-ink text-ink"}`}><span>{g.head}</span><span>{g.rows.length}</span></p>
          <ul>
            {g.rows.map((r) => {
              const s0 = 0.5 + (n++) * 0.55;
              const k = ease(t, s0, s0 + 0.4), test = seg(t, s0 + 0.1, s0 + 0.7), stamp = ease(t, s0 + 0.7, s0 + 0.9);
              return (
                <li key={r.label} className="relative grid h-[60px] grid-cols-[minmax(0,1fr)_auto_120px] items-center gap-6 border-b border-line" style={{ opacity: k }}>
                  <span className={`truncate font-[family-name:var(--font-display)] text-[24px] leading-none font-medium tracking-[-0.02em] ${g.found ? "text-ink" : "text-ink-2"}`}>{r.label}</span>
                  <span className={`text-[16px] whitespace-nowrap ${g.found ? "text-flow" : "text-ink-2"}`}>{r.metric}</span>
                  <span className={`justify-self-end border px-2 py-1 text-[13px] font-medium whitespace-nowrap ${g.found ? "border-flow bg-flow text-paper" : "border-ink-2 text-ink-2"}`} style={{ opacity: stamp, transform: `scale(${lerp(1.25, 1, stamp)})` }}>{g.found ? "Helped" : "Didn't help"}</span>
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

/* ------------------------------------------------------------------ 07 · every alert shows why: one real alert card + what to tune */
export type Tune = { want: string; take: number; right: number; times: number | null };
export function TuneLine({ tune, lead, className = "" }: { tune: Tune[]; lead: number; className?: string }) {
  if (!tune.length) return null;
  return (
    <div className={`grid grid-cols-2 gap-6 border border-flow bg-flow-wash px-5 py-4 ${className}`}>
      {tune.map((x) => (
        <p key={x.want} className="text-[16px] leading-snug">
          <span className="block font-medium text-flow">{x.want}</span>
          Take our top {x.take.toLocaleString("en")}: <span className="font-medium">{x.right} in 100</span> come true{x.times ? <>, and you see <span className="font-medium">{x.times}× as many</span> tenders</> : null}.
        </p>
      ))}
      <p className="col-span-2 -mt-3 text-[13px] text-ink-2">{lead} months ahead, picks for each month</p>
    </div>
  );
}
export function AlertWhy({ clock, a, evidence }: { clock: Clock; a: Scored; evidence: Evidence[] }) {
  const t = useT(clock, 10, 8);
  const fade = 1 - seg(t, 9.3, 9.9);
  const rs = a.reasons ?? [];
  const max = Math.max(...rs.map((r) => r.weight), 0.01);
  return (
    <div className="absolute inset-0 flex flex-col justify-center gap-5" style={{ opacity: fade }}>
      <article className="border border-ink bg-paper" style={{ opacity: ease(t, 0.3, 1), transform: `translateY(${(1 - ease(t, 0.3, 1)) * 12}px)` }}>
        <header className="flex items-start justify-between gap-6 border-b border-ink px-6 py-4">
          <div className="min-w-0">
            <p className="text-[14px] text-ink-2">Real alert · {a.cpv_label}</p>
            <h3 className="mt-1 line-clamp-2 font-[family-name:var(--font-display)] text-[28px] leading-[1.02] font-medium tracking-[-0.02em]">{a.buyer}</h3>
          </div>
          <dl className="grid shrink-0 grid-cols-2 gap-6 text-right">
            <div><dt className="text-[14px] text-ink-2">When</dt><dd className="mt-1 text-[16px] whitespace-nowrap">{fmtWindow(a.window)}</dd></div>
            <div><dt className="text-[14px] text-ink-2">Chance</dt><dd className="mt-1 font-[family-name:var(--font-display)] text-[32px] leading-none font-medium text-flow">{fmtChance(a.pWindow)}</dd></div>
          </dl>
        </header>
        <div className="px-6 pt-3 pb-1">
          <p className="text-[14px] text-ink-2">3 reasons, biggest first</p>
          <ol className="mt-1">
            {rs.map((r, i) => {
              const k = easeInOut(seg(t, 1.2 + i * 0.6, 2.2 + i * 0.6));
              return (
                <li key={i} className="grid grid-cols-[20px_minmax(0,1fr)_200px] items-center gap-4 border-b border-line py-2.5 last:border-b-0">
                  <span className="text-[14px] text-ink-2">{i + 1}</span>
                  <span className="text-[17px] leading-snug">{r.text}</span>
                  <span className="relative h-3"><span className="absolute inset-y-0 left-0 block bg-flow-bright" style={{ width: `${(r.weight / max) * 100 * k}%`, minWidth: 2 }} /></span>
                </li>
              );
            })}
          </ol>
        </div>
        <footer className="border-t border-ink px-6 py-3" style={{ opacity: ease(t, 3.4, 4) }}>
          <p className="text-[14px] text-ink-2">The notices behind it</p>
          <ul className="mt-1 flex flex-col gap-1.5">
            {evidence.map((e) => (
              <li key={e.notice_ref} className="grid grid-cols-[104px_minmax(0,1fr)_auto] items-baseline gap-4">
                <span className="text-[14px] text-ink-2">{fmtDate(e.date)}</span>
                <span className="truncate text-[15px]" title={e.what}>{e.what}</span>
                {e.url && <a href={e.url} target="_blank" rel="noreferrer" className="text-[14px] whitespace-nowrap underline underline-offset-4 hover:text-ink-2">Open ↗</a>}
              </li>
            ))}
          </ul>
        </footer>
      </article>
    </div>
  );
}

/* ------------------------------------------------------------------ 08 · the real bid book, ranked by expected € */
export function RealBook({ clock, rows, stops, stopCount, margin, bidCost }: { clock: Clock; rows: Scored[]; stops: Stop[]; stopCount: number; margin: number; bidCost: number }) {
  const t = useT(clock, 10, 8);
  const fade = 1 - seg(t, 9.3, 9.9);
  const max = Math.max(...rows.map((r) => r.ev ?? 0), 1);
  const terms = ["Chance of the tender", "×", "Your chance to win", "×", "Value", "×", `Your margin ${Math.round(margin * 100)}%`, "−", `Bid cost ${eur(bidCost)}`];
  const COLS = "grid-cols-[24px_minmax(0,1fr)_108px_52px_84px_72px_124px]";
  return (
    <div className="absolute inset-0 flex flex-col justify-center gap-6" style={{ opacity: fade }}>
      <div className="flex flex-wrap items-center gap-1.5" aria-label={`€ you could earn = ${terms.join(" ")}`}>
        {terms.map((x, i) => {
          const k = ease(t, 0.1 + i * 0.08, 0.5 + i * 0.08);
          return x.length === 1
            ? <span key={i} className="text-[16px] text-ink-2" style={{ opacity: k }}>{x}</span>
            : <span key={i} className="border border-ink px-2 py-1 text-[14px]" style={{ opacity: k }}>{x}</span>;
        })}
        <span className="ml-1 border border-flow bg-flow px-2 py-1 text-[14px] text-paper" style={{ opacity: ease(t, 0.9, 1.3) }}>= € you could earn</span>
      </div>
      <div>
        <div className={`grid ${COLS} gap-3 border-b border-ink pb-2 text-[14px] text-ink-2`}>
          <span>#</span><span>Buyer · what they&apos;ll buy</span><span>When</span><span className="text-right">Chance</span><span className="text-right" title="From the number of bids on the buyer's last award, plus you">You win</span><span className="text-right">Value</span><span className="text-right">€ you could earn</span>
        </div>
        <ol>
          {rows.map((r, i) => {
            const k = ease(t, 1.3 + i * 0.25, 1.9 + i * 0.25);
            const bar = easeInOut(seg(t, 1.6 + i * 0.25, 2.6 + i * 0.25));
            return (
              <li key={r.id} className={`grid ${COLS} h-[56px] items-center gap-3 border-b border-line`} style={{ opacity: k, transform: `translateY(${(1 - k) * 10}px)` }}>
                <span className="text-[14px] text-ink-2">{i + 1}</span>
                <span className="min-w-0">
                  <span className="block truncate text-[16px] font-medium" title={r.buyer}>{r.buyer}</span>
                  <span className="block truncate text-[14px] text-ink-2">{r.cpv_label}</span>
                </span>
                <span className="text-[14px] whitespace-nowrap">{fmtWindowShort(r.window)}</span>
                <span className="text-right text-[15px]">{fmtChance(r.pWindow)}</span>
                <span className="text-right text-[15px] leading-tight">1 in {r.bidsUsed + 1}{!r.bidsKnown && <span className="block text-[12px] text-ink-2">assumed</span>}</span>
                <span className="text-right text-[15px]">{r.valueUsed != null ? eur(r.valueUsed) : "—"}</span>
                <span className="flex items-center justify-end gap-2">
                  <span className="relative h-3 w-[40px]"><span className="absolute inset-y-0 right-0 block bg-flow-bright" style={{ width: `${((r.ev ?? 0) / max) * 100 * bar}%` }} /></span>
                  <span className="w-[72px] text-right text-[17px] font-medium text-flow">{eur(r.ev ?? 0)}</span>
                </span>
              </li>
            );
          })}
        </ol>
        <div style={{ opacity: ease(t, 3.4, 4) }}>
          <p className="mt-5 flex justify-between border-b border-dashed border-stop pb-2 text-[15px] text-stop"><span>⊘ Skip: a strong incumbent wins here</span><span>{stopCount} places</span></p>
          <ul>
            {stops.map((s) => (
              <li key={s.id} className={`grid grid-cols-[24px_minmax(0,1fr)_auto] h-[52px] items-center gap-3 border-b border-[#F2C9C0] bg-stop-wash`}>
                <span className="pl-1 text-[14px] text-stop">⊘</span>
                <span className="min-w-0">
                  <span className="block truncate text-[16px] font-medium" title={s.buyer}>{s.buyer}</span>
                  <span className="block truncate text-[14px] text-ink-2">{s.cpv_label}</span>
                </span>
                <span className="pr-2 text-right text-[14px] text-stop">won {s.incumbent_wins} of {s.awards_counted}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ 04 · the grant names the project: tenders after a grant vs the year before (grants.json) */
export function GrantVs({ clock, after, afterLabel, before, beforeLabel, lag, foot }: {
  clock: Clock; after: number; afterLabel: string; before: number; beforeLabel: string; lag: string; foot: string;
}) {
  const t = useT(clock, 9, 7);
  const fade = 1 - seg(t, 8.4, 8.9);
  const kA = easeInOut(seg(t, 0.4, 1.8)), kB = easeInOut(seg(t, 1.2, 2.4));
  const rows = [
    { v: after, k: kA, label: afterLabel, color: C.flow, bar: C.flowB, big: 120 },
    { v: before, k: kB, label: beforeLabel, color: C.ink2, bar: C.ghost, big: 64 },
  ];
  return (
    <div className="absolute inset-0 flex flex-col justify-center gap-10" style={{ opacity: fade }}
      role="img" aria-label={`Polish government grants: ${pc0(after)} ${afterLabel}, vs ${pc0(before)} ${beforeLabel}. ${lag}.`}>
      <p className="border-b border-ink pb-2 text-[16px] text-ink-2">Grants that got a matching tender on Poland&apos;s tender portal</p>
      {rows.map((r, i) => (
        <div key={i} className="grid grid-cols-[260px_minmax(0,1fr)] items-end gap-8">
          <div>
            <p className="font-[family-name:var(--font-display)] leading-[0.85] font-medium tracking-[-0.04em] tabular-nums" style={{ fontSize: r.big, color: r.color }}>{i === 1 && <span className="mr-3 text-[32px] tracking-normal">vs</span>}{Math.round(r.v * 100 * r.k)}%</p>
            <p className="mt-3 text-[18px]" style={{ color: r.color }}>{r.label}</p>
          </div>
          <div className="relative mb-10 h-6 bg-wash"><span className="absolute inset-y-0 left-0 block" style={{ width: `${r.v * 100 * r.k}%`, background: r.bar }} /></div>
        </div>
      ))}
      <div style={{ opacity: ease(t, 2.6, 3.2) }}>
        <p className="text-[22px] font-medium text-flow">{lag}</p>
        <p className="mt-1 text-[14px] text-ink-2">{foot}</p>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ 03 · honest chances: calibration (model.json) */
export function HonestChances({ clock, bins, note }: { clock: Clock; bins: { predicted: number; observed: number }[]; note: string }) {
  const t = useT(clock, 10, 8);
  const fade = 1 - seg(t, 9.3, 9.9);
  const S = 400, P = 56, top = 12;
  const sx = (v: number) => P + v * (S - P - top);
  const sy = (v: number) => S - P - v * (S - P - top);
  const k = easeInOut(seg(t, 0.8, 3));
  const shown = bins.filter((_, i) => i / bins.length <= k);
  return (
    <div className="absolute inset-0 flex flex-col justify-center gap-5" style={{ opacity: fade }}>
      <div className="flex items-end gap-8">
        <svg viewBox={`0 0 ${S} ${S}`} className="h-[400px] w-[400px] shrink-0" role="img"
          aria-label={`Chance we gave vs share that happened: ${bins.map((b) => `${pc0(b.predicted)} said, ${pc0(b.observed)} happened`).join("; ")}.`}>
          {[0, 0.25, 0.5, 0.75, 1].map((v) => (
            <g key={v}>
              <line x1={sx(0)} x2={sx(1)} y1={sy(v)} y2={sy(v)} stroke={v === 0 ? C.ink : C.line} />
              <line x1={sx(v)} x2={sx(v)} y1={sy(0)} y2={sy(1)} stroke={v === 0 ? C.ink : C.line} />
              {v % 0.5 === 0 && <>
                <text x={sx(0) - 8} y={sy(v) + 5} textAnchor="end" fontFamily="var(--font-body)" fontSize={14} fill={C.ink2}>{v * 100}%</text>
                <text x={sx(v)} y={sy(0) + 22} textAnchor={v === 1 ? "end" : v === 0 ? "start" : "middle"} fontFamily="var(--font-body)" fontSize={14} fill={C.ink2}>{v * 100}%</text>
              </>}
            </g>
          ))}
          <line x1={sx(0)} y1={sy(0)} x2={sx(1)} y2={sy(1)} stroke={C.mute} strokeDasharray="5 4" strokeWidth={1.5} />
          <text x={sx(0.62)} y={sy(0.62) - 12} fontFamily="var(--font-body)" fontSize={14} fill={C.mute} transform={`rotate(-45 ${sx(0.62)} ${sy(0.62) - 12})`}>perfect</text>
          {shown.length > 1 && <polyline points={shown.map((b) => `${r2(sx(b.predicted))},${r2(sy(b.observed))}`).join(" ")} fill="none" stroke={C.flow} strokeWidth={2.5} />}
          {shown.map((b, i) => <circle key={i} cx={r2(sx(b.predicted))} cy={r2(sy(b.observed))} r={7} fill={C.flowB} stroke="#fff" strokeWidth={2} />)}
          <text x={sx(0.5)} y={S - 6} textAnchor="middle" fontFamily="var(--font-body)" fontSize={15} fill={C.ink}>Chance we gave</text>
          <text x={14} y={sy(0.5)} textAnchor="middle" fontFamily="var(--font-body)" fontSize={15} fill={C.ink} transform={`rotate(-90 14 ${sy(0.5)})`}>Share that happened</text>
        </svg>
        <p className="mb-14 max-w-[30ch] text-[15px] leading-snug text-ink-2" style={{ opacity: ease(t, 2.6, 3.2) }}>{note}</p>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ 06 · how the model works: one formula, plain inputs (model.json features) */
export function ModelInputs({ clock, inputs, total, info }: { clock: Clock; inputs: { label: string; w: number }[]; total: number; info: string }) {
  const t = useT(clock, 10, 8);
  const fade = 1 - seg(t, 9.3, 9.9);
  const max = Math.max(0.01, ...inputs.map((f) => Math.abs(f.w)));
  const steps = ["Past notices", `${total} plain inputs`, "Chance of a tender"];
  return (
    <div className="absolute inset-0 flex flex-col justify-center gap-8" style={{ opacity: fade }}>
      <div className="flex items-center gap-3" style={{ opacity: ease(t, 0.1, 0.7) }}>
        {steps.map((x, i) => (
          <span key={x} className="flex items-center gap-3">
            <span className={`border px-4 py-2.5 text-[17px] ${i === 2 ? "border-flow bg-flow text-paper" : "border-ink"}`}>{x}</span>
            {i < 2 && <span className="text-[20px] text-ink-2">→</span>}
          </span>
        ))}
        <span className="ml-2"><Info text={info} label="The formula" align="right" /></span>
      </div>
      <div>
        <p className="flex justify-between border-b border-ink pb-2 text-[15px] text-ink-2"><span>The inputs that weigh most</span><span><span className="text-flow">■</span> raises the chance · <span className="text-mute">■</span> lowers it</span></p>
        <ul className="mt-1">
          {inputs.map((f, i) => {
            const k = easeInOut(seg(t, 0.8 + i * 0.2, 1.8 + i * 0.2));
            return (
              <li key={f.label} className="grid h-11 grid-cols-[minmax(0,1fr)_280px] items-center gap-6 border-b border-line">
                <span className="text-[17px]">{f.label}</span>
                <span className="relative block h-3.5 bg-wash"><span className="absolute inset-y-0 left-0" style={{ width: `${(Math.abs(f.w) / max) * 100 * k}%`, minWidth: 2, background: f.w >= 0 ? C.flow : C.ghost }} /></span>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
