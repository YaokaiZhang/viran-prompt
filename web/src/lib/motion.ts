/** Small motion helpers shared by every visual. */
export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
/** Maps p inside [a, b] to 0..1, clamped. */
export const seg = (p: number, a: number, b: number) => clamp((p - a) / (b - a));
/** Smoothstep. */
export const sm = (t: number) => t * t * (3 - 2 * t);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** CSS cubic-bezier as a JS easing function (Newton + bisection fallback). */
export function bezier(x1: number, y1: number, x2: number, y2: number) {
  const bx = (t: number) => 3 * x1 * t * (1 - t) ** 2 + 3 * x2 * t * t * (1 - t) + t ** 3;
  const by = (t: number) => 3 * y1 * t * (1 - t) ** 2 + 3 * y2 * t * t * (1 - t) + t ** 3;
  const dx = (t: number) => 3 * x1 * (1 - t) ** 2 + 6 * (x2 - x1) * t * (1 - t) + 3 * (1 - x2) * t * t;
  return (x: number) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 6; i++) {
      const e = bx(t) - x;
      if (Math.abs(e) < 1e-5) return by(t);
      const d = dx(t);
      if (Math.abs(d) < 1e-6) break;
      t = clamp(t - e / d);
    }
    let lo = 0, hi = 1;
    for (let i = 0; i < 24; i++) { t = (lo + hi) / 2; if (bx(t) < x) lo = t; else hi = t; }
    return by(t);
  };
}
export const easeOut = bezier(0.22, 1, 0.36, 1);
export const easeInOut = bezier(0.65, 0, 0.35, 1);
export const easeCover = bezier(0.85, 0, 0.15, 1);
export const easeDrain = bezier(0.45, 0, 0.75, 1);

/** Euro formatting for figures: €4.82M, €182K, −€14K. */
export function eur(v: number, digits?: number) {
  const s = v < 0 ? "−" : "";
  const a = Math.abs(v);
  if (a >= 1e6) return `${s}€${(a / 1e6).toFixed(digits ?? (a >= 1e8 ? 0 : a >= 1e7 ? 1 : 2))}M`;
  if (a >= 1e3) return `${s}€${Math.round(a / 1e3)}K`;
  return `${s}€${Math.round(a)}`;
}
