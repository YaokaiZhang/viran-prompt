/** How many 3D story views are on screen; the shared canvas only renders while this is > 0. */
let n = 0;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
export const stage = {
  inc() { n++; emit(); },
  dec() { n = Math.max(0, n - 1); emit(); },
  get: () => n,
  sub(f: () => void) { subs.add(f); return () => { subs.delete(f); }; },
};
