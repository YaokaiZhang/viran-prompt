/** Tender sheet icon: outline + 3 interior hairlines. Use inside an <svg>. `draw` 0..1 animates the stroke. */
export function Sheet({ x, y, w = 24, h = 30, draw = 1, color = "#0A0A0A", fill = "#ffffff", opacity = 1, strokeWidth = 1.25 }: {
  x: number; y: number; w?: number; h?: number; draw?: number; color?: string; fill?: string; opacity?: number; strokeWidth?: number;
}) {
  const per = 2 * (w + h);
  const lines = [0.6, 0.4, 0.7];
  const ld = Math.max(0, Math.min(1, (draw - 0.6) / 0.4));
  return (
    <g opacity={opacity}>
      <rect x={x} y={y} width={w} height={h} fill={fill} stroke={color} strokeWidth={strokeWidth} strokeDasharray={per} strokeDashoffset={per * (1 - Math.min(1, draw / 0.6))} />
      {lines.map((f, i) => (
        <line key={i} x1={x + w * 0.18} x2={x + w * 0.18 + w * 0.64 * f * ld} y1={y + h * (0.28 + i * 0.2)} y2={y + h * (0.28 + i * 0.2)} stroke={color} strokeWidth={1} opacity={ld > 0 ? 1 : 0} />
      ))}
    </g>
  );
}
