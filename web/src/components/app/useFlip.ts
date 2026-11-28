"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

export type Present<T> = { item: T; leaving: boolean; entering: boolean };

/** Keeps removed items for `ms` so they can collapse out; new items are flagged entering. */
export function usePresence<T>(items: T[], key: (t: T) => string, ms = 240) {
  const [list, setList] = useState<Present<T>[]>(() => items.map((item) => ({ item, leaving: false, entering: false })));
  const keyRef = useRef(key);
  useEffect(() => { keyRef.current = key; });
  useEffect(() => {
    const k = keyRef.current;
    let t = 0 as unknown as ReturnType<typeof setTimeout>;
    setList((prev) => {
      const now = new Set(items.map(k));
      const before = new Set(prev.filter((e) => !e.leaving).map((e) => k(e.item)));
      const next: Present<T>[] = items.map((item) => ({ item, leaving: false, entering: !before.has(k(item)) }));
      prev.forEach((e, idx) => {
        if (!now.has(k(e.item)) && !e.leaving) next.splice(Math.min(idx, next.length), 0, { item: e.item, leaving: true, entering: false });
      });
      return next;
    });
    t = setTimeout(() => setList(items.map((item) => ({ item, leaving: false, entering: false }))), ms);
    return () => clearTimeout(t);
  }, [items, ms]);
  return list;
}

/** FLIP: animates children with [data-flip] from their previous position to the new one. */
export function useFlip(container: React.RefObject<HTMLElement | null>, deps: unknown, dur = 420) {
  const pos = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    const el = container.current;
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const nodes = Array.from(el.querySelectorAll<HTMLElement>("[data-flip]"));
    const next = new Map<string, number>();
    nodes.forEach((n) => next.set(n.dataset.flip!, n.getBoundingClientRect().top));
    if (!reduce) {
      nodes.forEach((n) => {
        const prev = pos.current.get(n.dataset.flip!);
        const now = next.get(n.dataset.flip!)!;
        if (prev === undefined || Math.abs(prev - now) < 1) return;
        n.animate([{ transform: `translateY(${prev - now}px)` }, { transform: "translateY(0)" }], { duration: dur, easing: "cubic-bezier(0.65, 0, 0.35, 1)" });
      });
    }
    pos.current = next;
  }, [deps, container, dur]);
}
