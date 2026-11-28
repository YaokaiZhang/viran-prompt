"use client";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type RefObject } from "react";
import { clamp, easeOut } from "./motion";

const RM = "(prefers-reduced-motion: reduce)";
function subscribeRM(cb: () => void) {
  const m = window.matchMedia(RM);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
}
/** prefers-reduced-motion, false during SSR. */
export function useReducedMotion() {
  return useSyncExternalStore(subscribeRM, () => window.matchMedia(RM).matches, () => false);
}

export function useMedia(q: string, ssr = false) {
  return useSyncExternalStore(
    (cb) => { const m = window.matchMedia(q); m.addEventListener("change", cb); return () => m.removeEventListener("change", cb); },
    () => window.matchMedia(q).matches,
    () => ssr,
  );
}

export const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/* ---------- One shared rAF scroll listener (4.0) ---------- */
type Sub = { el: HTMLElement; set: (p: number) => void; last: number };
const subs = new Set<Sub>();
let raf = 0;
function measure() {
  raf = 0;
  const vh = window.innerHeight;
  subs.forEach((s) => {
    const r = s.el.getBoundingClientRect();
    const total = r.height - vh;
    const p = total > 1 ? clamp(-r.top / total) : r.top <= 0 ? 1 : 0;
    if (Math.abs(p - s.last) > 0.0004 || (p !== s.last && (p === 0 || p === 1))) {
      s.last = p;
      s.el.style.setProperty("--p", p.toFixed(4));
      s.set(p);
    }
  });
}
function onScroll() { if (!raf) raf = requestAnimationFrame(measure); }

/** Scroll progress through a tall section: 0 when its top meets the viewport top, 1 when its bottom meets the viewport bottom. */
export function useScrollProgress(ref: RefObject<HTMLElement | null>) {
  const reduced = useReducedMotion();
  const [p, setP] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (reduced) { setP(1); return; }
    const sub: Sub = { el, set: setP, last: -1 };
    if (subs.size === 0) {
      window.addEventListener("scroll", onScroll, { passive: true });
      window.addEventListener("resize", onScroll);
    }
    subs.add(sub);
    onScroll();
    return () => {
      subs.delete(sub);
      if (subs.size === 0) {
        window.removeEventListener("scroll", onScroll);
        window.removeEventListener("resize", onScroll);
      }
    };
  }, [ref, reduced]);
  return reduced ? 1 : p;
}

/** Sets `shown` once the element is 35% visible. */
export function useInView<T extends Element>(threshold = 0.35) {
  const ref = useRef<T>(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setShown(true); io.disconnect(); } }, { threshold });
    io.observe(el);
    return () => io.disconnect();
  }, [threshold]);
  return { ref, shown };
}

/** Element width via ResizeObserver (for charts drawn in real pixels). */
export function useWidth<T extends Element>(initial = 960) {
  const ref = useRef<T>(null);
  const [w, setW] = useState(initial);
  useIsoLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(1, Math.round(e.contentRect.width))));
    ro.observe(el);
    setW(Math.max(1, Math.round(el.getBoundingClientRect().width)));
    return () => ro.disconnect();
  }, []);
  return { ref, w };
}

/** Tween a number toward `target` (rAF). Reduced motion jumps. */
export function useTween(target: number, dur = 900, delay = 0, ease: (t: number) => number = easeOut, from = 0) {
  const reduced = useReducedMotion();
  const [v, setV] = useState(from);
  const cur = useRef(from);
  useEffect(() => {
    if (reduced) { cur.current = target; setV(target); return; }
    const a = cur.current;
    let id = 0, t0 = 0;
    const tick = (now: number) => {
      if (!t0) t0 = now + delay;
      const k = clamp((now - t0) / dur);
      const val = a + (target - a) * ease(k);
      cur.current = val;
      setV(val);
      if (k < 1) id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [target, dur, delay, ease, reduced]);
  return reduced ? target : v;
}

/** Mount flag (for one-time load animations that must start from 0). */
export function useMounted() {
  const [m, setM] = useState(false);
  useEffect(() => { const id = requestAnimationFrame(() => setM(true)); return () => cancelAnimationFrame(id); }, []);
  return m;
}

/* ---------- WebGL support (cached) ---------- */
let GL: boolean | null = null;
function probeGL() {
  if (GL !== null) return GL;
  try {
    const c = document.createElement("canvas");
    GL = !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch { GL = false; }
  return GL;
}
/** null during SSR / first paint, then whether WebGL is available. */
export function useWebGL() {
  return useSyncExternalStore(() => () => {}, () => probeGL(), () => null);
}

/** Seconds since `t0` while `active` (re-renders every frame), frozen otherwise. */
export function useLoopClock(active: boolean, t0: number, still = 0) {
  const [t, setT] = useState(still);
  useEffect(() => {
    if (!active) return;
    let id = 0;
    const tick = () => { setT((performance.now() - t0) / 1000); id = requestAnimationFrame(tick); };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [active, t0]);
  return active ? t : still;
}
