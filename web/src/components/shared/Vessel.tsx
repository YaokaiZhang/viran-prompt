"use client";
import { rungs as makeRungs, isFilled, LIP } from "@/lib/vessel";
import type { PotState } from "@/data/sim";

/**
 * SVG pot (the hero vessel without turning): stacked hairline rungs on the lathe profile.
 * `fill` 0..1 is the remaining balance. State colours the filled rungs.
 */
export function Vessel({
  fill,
  state = "healthy",
  n = 24,
  width = 160,
  height = 240,
  glyphs = false,
  highlight = false,
  drip = false,
  className = "",
  label,
}: {
  fill: number;
  state?: PotState;
  n?: number;
  width?: number;
  height?: number;
  glyphs?: boolean;
  highlight?: boolean;
  drip?: boolean;
  className?: string;
  label?: string;
}) {
  const cx = width / 2;
  const top = height * 0.07, bottom = height * 0.86;
  const halfW = width * 0.46;
  const rs = makeRungs(n, top, bottom, halfW);
  const filledColor = state === "drawing" ? "#0E8A57" : "#0A0A0A";
  const surface = rs.find((r) => isFilled(r.t, fill));
  const empty = state === "empty";
  const spoutW = rs[n - 1].r * 2 + 4;
  return (
    <svg viewBox={`0 0 ${width} ${height}`} width="100%" className={className} role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      {highlight && <rect x="0" y="0" width={width} height={height} fill="#E6F6EE" />}
      <line x1={cx - LIP * halfW} x2={cx + LIP * halfW} y1={top - 6} y2={top - 6} stroke="#0A0A0A" strokeWidth={1} />
      {rs.map((r) => {
        const f = isFilled(r.t, fill) && !empty;
        const isSurf = surface && surface.i === r.i && !empty;
        const bottomStop = empty && r.i >= n - 4;
        return (
          <g key={r.i}>
            <line x1={cx - r.r} x2={cx + r.r} y1={r.y} y2={r.y}
              stroke={bottomStop ? "#D23A1E" : isSurf ? "#0A0A0A" : f ? (state === "drawing" ? "#7CCFA6" : "#BDBDBD") : "#E4E4E4"}
              strokeWidth={1} />
            <circle cx={cx - r.r} cy={r.y} r={1.4} fill={bottomStop ? "#D23A1E" : f ? filledColor : "#C9C9C9"} />
            <circle cx={cx + r.r} cy={r.y} r={1.4} fill={bottomStop ? "#D23A1E" : f ? filledColor : "#C9C9C9"} />
            {glyphs && r.i % 3 === 0 && (
              <text x={cx - r.r - 4} y={r.y + 3} textAnchor="end" fontSize="8" fontFamily="var(--font-mono)" fill={f ? "#0A0A0A" : "#C9C9C9"}>{(r.i * 7) % 10}</text>
            )}
          </g>
        );
      })}
      {surface && !empty && <line x1={cx - surface.r - 8} x2={cx - surface.r - 2} y1={surface.y} y2={surface.y} stroke="#0A0A0A" strokeWidth={1} />}
      {/* spout */}
      <rect x={cx - spoutW / 2} y={bottom + 2} width={spoutW} height={height * 0.05} fill={empty ? "url(#hatch-stop)" : "none"} stroke={empty ? "#D23A1E" : "#C9C9C9"} strokeWidth={1} />
      {drip && !empty && fill > 0.02 && (
        <text className="drip" x={cx} y={bottom + height * 0.06 + 12} textAnchor="middle" fontSize="11" fontFamily="var(--font-mono)" fontWeight={500} fill="#1DBF73">€</text>
      )}
    </svg>
  );
}

/** Small glyph of the pot (wordmark, rows): 8 rungs on the shared profile. fill 0..1. */
export function VesselMini({ fill, state = "healthy", w = 14, h = 20, label }: { fill: number; state?: PotState; w?: number; h?: number; label?: string }) {
  const rs = makeRungs(8, 3, h - 2, w * 0.5);
  const empty = state === "empty";
  const col = state === "drawing" ? "#0E8A57" : "#0A0A0A";
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true} className="shrink-0">
      <line x1={w / 2 - LIP * w * 0.5} x2={w / 2 + LIP * w * 0.5} y1={1} y2={1} stroke="#0A0A0A" strokeWidth={1} />
      {rs.map((r) => {
        const f = !empty && isFilled(r.t, fill);
        const stop = empty && r.i >= 6;
        return <line key={r.i} x1={w / 2 - Math.max(0.8, r.r)} x2={w / 2 + Math.max(0.8, r.r)} y1={r.y} y2={r.y} stroke={stop ? "#D23A1E" : f ? col : "#C9C9C9"} strokeWidth={stop || f ? 1.4 : 1} />;
      })}
    </svg>
  );
}

/** 10x10 vessel glyph for the wordmark; fill 0..1. */
export function VesselGlyph({ fill, size = 10 }: { fill: number; size?: number }) {
  return <VesselMini fill={fill} w={size} h={Math.round(size * 1.4)} />;
}
