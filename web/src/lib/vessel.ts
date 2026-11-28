/** Lip width as a share of W (drawn as a 1px ink line at t = 0). */
export const LIP = 0.26;

/** The pot's lathe profile (3.2): half-width as a function of t (0 = neck top, 1 = spout). */
const KF: [number, number][] = [[0, 0.2], [0.05, 0.18], [0.1, 0.18], [0.16, 0.5], [0.3, 0.7], [0.55, 0.68], [0.75, 0.4], [0.88, 0.12], [1, 0.08]];

export function profile(t: number) {
  if (t <= 0) return KF[0][1];
  for (let i = 1; i < KF.length; i++) {
    const [t1, r1] = KF[i];
    if (t <= t1) {
      const [t0, r0] = KF[i - 1];
      const k = (t - t0) / (t1 - t0);
      // the funnel (t >= 0.75) is a straight cone; everything above is smooth
      return t0 >= 0.75 ? r0 + (r1 - r0) * k : r0 + (r1 - r0) * k * k * (3 - 2 * k);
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
