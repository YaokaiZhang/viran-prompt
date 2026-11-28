/** The pot's lathe profile (3.2): half-width as a function of t (0 = neck top, 1 = spout). */
const KF: [number, number][] = [[0, 0.22], [0.06, 0.2], [0.14, 0.46], [0.32, 0.62], [0.58, 0.6], [0.8, 0.34], [0.92, 0.1], [1, 0.06]];

export function profile(t: number) {
  if (t <= 0) return KF[0][1];
  for (let i = 1; i < KF.length; i++) {
    const [t1, r1] = KF[i];
    if (t <= t1) {
      const [t0, r0] = KF[i - 1];
      const k = (t - t0) / (t1 - t0);
      return r0 + (r1 - r0) * k * k * (3 - 2 * k);
    }
  }
  return KF[KF.length - 1][1];
}

/** Rung geometry for an SVG pot of n rungs. Returns y and half-width in the given box. */
export function rungs(n: number, top: number, bottom: number, halfW: number) {
  return Array.from({ length: n }, (_, i) => {
    const t = i / (n - 1);
    return { i, t, y: top + t * (bottom - top), r: profile(t) * halfW };
  });
}

/** True when rung t (0 top, 1 bottom) sits under the fill level (0..1, rising from the spout). */
export const isFilled = (t: number, level: number) => level > 0.001 && 1 - t <= level + 1e-6;
