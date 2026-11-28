"use client";
import { useId } from "react";
import type { PotState } from "@/data/sim";

/**
 * The money pot in 2D: a glass mason jar holding stacked coins.
 * `fill` 0..1 is the remaining balance; state colours it (drawing = green, empty = red hatch + ⊘).
 * Used by the app screens and as the no-WebGL / reduced-motion fallback of the 3D pot.
 */

const INK = "#0A0A0A", FLOW = "#0E8A57", FLOWB = "#1DBF73", STOP = "#D23A1E", GHOST = "#C9C9C9";

function jarPath(w: number, h: number) {
  const nl = w * 0.27, nr = w * 0.73, top = h * 0.05, nb = h * 0.15;
  const bl = w * 0.08, br = w * 0.92, sh = h * 0.27, bot = h * 0.97, r = w * 0.09;
  return `M${nl} ${top} L${nl} ${nb} C${nl} ${h * 0.2} ${bl} ${h * 0.19} ${bl} ${sh} L${bl} ${bot - r} Q${bl} ${bot} ${bl + r} ${bot} L${br - r} ${bot} Q${br} ${bot} ${br} ${bot - r} L${br} ${sh} C${br} ${h * 0.19} ${nr} ${h * 0.2} ${nr} ${nb} L${nr} ${top}`;
}

const JIT = [0.13, 0.71, 0.37, 0.92, 0.05, 0.58, 0.81, 0.26, 0.46, 0.67, 0.19, 0.88];

export function Jar({
  fill,
  state = "healthy",
  width = 160,
  height = 220,
  drip = false,
  highlight = false,
  className = "",
  label,
  box,
}: {
  fill: number;
  state?: PotState;
  width?: number;
  height?: number;
  drip?: boolean;
  highlight?: boolean;
  className?: string;
  label?: string;
  /** Place inside a parent SVG instead of filling the width. */
  box?: { x: number; y: number; w: number; h: number };
}) {
  const id = useId().replace(/:/g, "");
  const w = width, h = height;
  const empty = state === "empty" || fill <= 0.001;
  const bot = h * 0.955, sh = h * 0.28;
  const usable = bot - sh;
  const level = empty ? 0 : Math.max(0, Math.min(1, fill));
  const surface = bot - usable * level;
  // coins: stacks standing side by side, heights jittered around the level
  const cols = 4;
  const inner = w * 0.8, x0 = w * 0.1;
  const cw = inner / cols * 0.96, ch = Math.max(3, h * 0.03), step = ch * 1.02;
  const accent = state === "drawing" ? FLOWB : INK;
  const stacks: { x: number; n: number; c: number }[] = [];
  for (let c = 0; c < cols; c++) {
    const jit = (JIT[(c * 3) % JIT.length] - 0.5) * 0.12;
    const top = Math.max(0, Math.min(1, level + (level > 0.02 ? jit : 0)));
    stacks.push({ x: x0 + (c + 0.5) * (inner / cols), n: Math.floor((usable * top) / step), c });
  }
  const coins: { x: number; y: number; k: number; top: boolean }[] = [];
  stacks.forEach((st) => {
    for (let i = 0; i < st.n; i++) coins.push({ x: st.x + Math.sin(i * 1.7 + st.c) * cw * 0.03, y: bot - ch / 2 - i * step, k: (i * 5 + st.c * 3) % 11, top: i === st.n - 1 });
  });
  return (
    <svg viewBox={`0 0 ${w} ${h}`} {...(box ? { x: box.x, y: box.y, width: box.w, height: box.h } : { width: "100%" })} className={className} role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <defs>
        <clipPath id={`jc${id}`}><path d={`${jarPath(w, h)} Z`} /></clipPath>
        <linearGradient id={`jg${id}`} x1="0" x2="1">
          <stop offset="0" stopColor="#000" stopOpacity="0.07" />
          <stop offset="0.18" stopColor="#000" stopOpacity="0" />
          <stop offset="0.8" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.09" />
        </linearGradient>
      </defs>
      {highlight && <rect x="0" y="0" width={w} height={h} fill="#E6F6EE" />}
      <ellipse cx={w / 2} cy={h * 0.975} rx={w * 0.46} ry={h * 0.018} fill="#000" opacity="0.08" />
      <g clipPath={`url(#jc${id})`}>
        <rect x="0" y="0" width={w} height={h} fill={`url(#jg${id})`} />
        {coins.map((c, i) => {
          const dark = c.k === 4 || c.k === 9;
          const green = state === "drawing" ? c.k === 2 || c.k === 7 || c.top : c.k === 6;
          const fill = green ? FLOWB : dark ? "#2b2d2f" : "#ffffff";
          const edge = green ? FLOW : dark ? INK : "#6b6f72";
          return (
            <g key={i}>
              <rect x={c.x - cw / 2} y={c.y - ch / 2} width={cw} height={ch} rx={ch * 0.5} fill={fill} stroke={edge} strokeWidth={0.6} />
              {c.top && <ellipse cx={c.x} cy={c.y - ch / 2} rx={cw / 2} ry={ch * 0.9} fill={fill} stroke={edge} strokeWidth={0.7} />}
              {c.top && <ellipse cx={c.x} cy={c.y - ch / 2} rx={cw * 0.3} ry={ch * 0.5} fill="none" stroke={green ? "#E6F6EE" : dark ? "#6b6f72" : GHOST} strokeWidth={0.6} />}
            </g>
          );
        })}
        {empty && <rect x="0" y={bot - h * 0.09} width={w} height={h * 0.09} fill="url(#hatch-stop)" />}
      </g>
      {!empty && level > 0 && <line x1={w * 0.02} x2={w * 0.07} y1={surface} y2={surface} stroke={accent} strokeWidth={1} />}
      <path d={jarPath(w, h)} fill="none" stroke={empty ? STOP : INK} strokeWidth={1.1} strokeLinejoin="round" />
      {[0.075, 0.105, 0.135].map((f) => <line key={f} x1={w * 0.26} x2={w * 0.74} y1={h * f} y2={h * f} stroke={empty ? STOP : INK} strokeWidth={0.7} opacity={0.55} />)}
      <line x1={w * 0.15} x2={w * 0.15} y1={h * 0.34} y2={h * 0.82} stroke="#fff" strokeWidth={w * 0.025} strokeLinecap="round" opacity={0.9} />
      {empty && (
        <g transform={`translate(${w / 2} ${h * 0.62})`}>
          <circle r={w * 0.11} fill="#fff" stroke={STOP} strokeWidth={1.4} />
          <line x1={-w * 0.078} y1={w * 0.078} x2={w * 0.078} y2={-w * 0.078} stroke={STOP} strokeWidth={1.4} />
        </g>
      )}
      {drip && !empty && (
        <g className="coin-rise">
          <ellipse cx={w / 2} cy={h * 0.03} rx={cw * 0.42} ry={ch * 0.42} fill={FLOWB} stroke={FLOW} strokeWidth={0.8} />
        </g>
      )}
    </svg>
  );
}

/** Kept for existing call sites: the ledger pot. */
export function Vessel(props: { fill: number; state?: PotState; n?: number; width?: number; height?: number; glyphs?: boolean; highlight?: boolean; drip?: boolean; className?: string; label?: string }) {
  const { fill, state, width = 160, height = 240, highlight, drip, className, label } = props;
  return <Jar fill={fill} state={state} width={width} height={height} highlight={highlight} drip={drip} className={className} label={label} />;
}

/** Small jar glyph (rows, wordmark): outline, level bar, red hatch when empty. */
export function VesselMini({ fill, state = "healthy", w = 14, h = 20, label }: { fill: number; state?: PotState; w?: number; h?: number; label?: string }) {
  const empty = state === "empty" || fill <= 0.001;
  const col = state === "drawing" ? FLOWB : INK;
  const top = h * 0.3, bot = h - 1.5;
  const lv = bot - (bot - top) * Math.max(0, Math.min(1, fill));
  const id = useId().replace(/:/g, "");
  const d = `M${w * 0.3} 1 L${w * 0.3} ${h * 0.18} Q${w * 0.08} ${h * 0.2} ${w * 0.08} ${h * 0.34} L${w * 0.08} ${bot - 1} Q${w * 0.08} ${bot} ${w * 0.2} ${bot} L${w * 0.8} ${bot} Q${w * 0.92} ${bot} ${w * 0.92} ${bot - 1} L${w * 0.92} ${h * 0.34} Q${w * 0.92} ${h * 0.2} ${w * 0.7} ${h * 0.18} L${w * 0.7} 1`;
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true} className="shrink-0">
      <defs><clipPath id={`m${id}`}><path d={`${d} Z`} /></clipPath></defs>
      <g clipPath={`url(#m${id})`}>
        {empty ? <rect x="0" y={bot - h * 0.22} width={w} height={h * 0.22} fill="url(#hatch-stop)" /> : (
          <>
            <rect x="0" y={lv} width={w} height={h} fill={col} />
            {Array.from({ length: 6 }, (_, i) => <line key={i} x1="0" x2={w} y1={bot - i * 2.6} y2={bot - i * 2.6} stroke="#fff" strokeWidth={0.6} opacity={0.7} />)}
          </>
        )}
      </g>
      <path d={d} fill="none" stroke={empty ? STOP : INK} strokeWidth={1} strokeLinejoin="round" />
    </svg>
  );
}

/** Wordmark glyph; fill 0..1. */
export function VesselGlyph({ fill, size = 10 }: { fill: number; size?: number }) {
  return <VesselMini fill={fill} w={size} h={Math.round(size * 1.4)} />;
}
