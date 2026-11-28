"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useMedia, useReducedMotion } from "@/lib/hooks";
import { stage } from "@/lib/stage";
import Link from "next/link";
import { PhoneCtx } from "./Stage";

export type Clock = { active: boolean; t0: number; phone: boolean };

/**
 * One story chapter: a full-viewport frame. Its visual autoplays from the moment it enters the
 * viewport (t0) and keeps looping while visible; scrolling only moves between chapters.
 */
export function Chapter({
  id,
  index,
  kicker,
  title,
  sentence,
  note,
  gate,
  link,
  tag,
  status,
  three = false,
  visual,
}: {
  id: string;
  index: number;
  kicker: string;
  title: string;
  sentence: string;
  /** Small corner label for illustrative / simulated parts of the visual. */
  note?: string;
  /** First chapter: waits for the cover to lift before revealing. */
  gate?: boolean;
  link?: { href: string; label: string };
  /** Small secondary reference (a legal / ID tag) under the sentence. */
  tag?: string;
  /** Evidence status of the chapter's claim: measured, tested and not found, or an untested idea. */
  status?: { tone: "measured" | "notfound" | "idea" | "progress"; text: string };
  /** Visual draws into the shared WebGL canvas. */
  three?: boolean;
  visual: (c: Clock) => ReactNode;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const phone = useMedia("(max-width: 1023px)", false);
  const [shown, setShown] = useState(false);
  const [clock, setClock] = useState({ active: false, t0: 0 });

  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    let on = false;
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting && e.intersectionRatio >= 0.3) setShown(true);
      const next = on ? e.intersectionRatio > 0.02 : e.isIntersecting && e.intersectionRatio >= 0.25;
      if (next === on) return;
      on = next;
      if (three) (on ? stage.inc : stage.dec)();
      setClock({ active: on, t0: performance.now() });
    }, { threshold: [0, 0.02, 0.25, 0.3, 0.5] });
    io.observe(el);
    return () => { io.disconnect(); if (on && three) stage.dec(); };
  }, [three]);

  // Wait for the cover to lift before the first chapter starts playing.
  const [lifted, setLifted] = useState(!gate);
  useEffect(() => {
    if (!gate) return;
    const check = () => setLifted(document.documentElement.dataset.lifted !== undefined);
    check();
    window.addEventListener("drawdown:lifted", check);
    return () => window.removeEventListener("drawdown:lifted", check);
  }, [gate]);

  const num = String(index).padStart(2, "0");
  const active = clock.active && lifted && !reduced;

  return (
    <section id={id} data-chapter={index} aria-labelledby={`${id}-title`} className="relative z-[1] border-t border-ink">
      <div
        ref={frame}
        data-shown={shown ? "" : undefined}
        data-gate={gate ? "" : undefined}
        className="reveal page grid h-[100svh] min-h-[600px] grid-rows-[auto_minmax(0,1fr)_auto] gap-3 pt-6 pb-5 md:pt-10 md:pb-10 lg:grid-cols-12 lg:grid-rows-1 lg:gap-6"
      >
        <div className="relative flex flex-col lg:col-span-4 lg:justify-center">
          <p className="reveal-fade t-meta text-ink-2 lg:absolute lg:top-0 lg:left-0">
            <span className="text-ink">{num}</span> / {kicker}
          </p>
          <div className="mt-4 lg:mt-0">
            <h2 id={`${id}-title`} tabIndex={-1} className="t-display-sm outline-none">
              {title.split("\n").map((l) => (
                <span key={l} className="mask"><span className="reveal-rise block">{l}</span></span>
              ))}
            </h2>
            <p className="reveal-fade t-lead mt-4 max-w-[32ch] text-ink-2 md:mt-6" style={{ ["--d" as string]: "200ms" }}>{sentence}</p>
            {status && (
              <p className={`reveal-fade t-meta mt-4 flex w-fit items-center gap-2 border px-2 py-1 ${status.tone === "measured" ? "border-flow text-flow" : status.tone === "notfound" ? "border-ink text-ink" : status.tone === "progress" ? "border-dashed border-flow text-flow" : "border-dashed border-ink-2 text-ink-2"}`} style={{ ["--d" as string]: "230ms" }}>
                <span aria-hidden="true">{status.tone === "measured" ? "✓" : status.tone === "notfound" ? "✕" : status.tone === "progress" ? "◐" : "?"}</span>{status.text}
              </p>
            )}
            {tag && <p className="reveal-fade t-meta mt-4 inline-flex border border-line px-2 py-1 text-ink-2" style={{ ["--d" as string]: "240ms" }}>{tag}</p>}
            {link && (
              <Link href={link.href} className="reveal-fade t-meta mt-3 inline-flex min-h-11 items-center underline underline-offset-4 hover:text-ink-2" style={{ ["--d" as string]: "260ms" }}>{link.label}</Link>
            )}
          </div>
        </div>
        <div className="reveal-fade relative flex min-h-0 flex-col self-stretch lg:col-span-8 lg:self-center" style={{ ["--d" as string]: "120ms" }}>
          <div className="relative min-h-0 w-full flex-1 lg:h-[72svh] lg:flex-none">
            <PhoneCtx.Provider value={phone}>{visual({ active, t0: clock.t0, phone })}</PhoneCtx.Provider>
          </div>
          {note && (
            <p className="t-meta relative z-[3] pt-3 text-right text-ink-2 max-lg:hidden">{note}</p>
          )}
        </div>
        {note && (
          <p className="t-meta flex items-center justify-end border-t border-line pt-3 text-ink-2 lg:hidden" aria-hidden="true">{note}</p>
        )}
      </div>
    </section>
  );
}

/** Fixed right-edge chapter ticks (desktop). */
export function ProgressRail({ labels }: { labels: string[] }) {
  const count = labels.length;
  const [active, setActive] = useState(-1);
  const [hide, setHide] = useState(false);
  useEffect(() => {
    let raf = 0;
    const measure = () => {
      raf = 0;
      const secs = Array.from(document.querySelectorAll<HTMLElement>("[data-chapter]"));
      const mid = window.innerHeight * 0.5;
      let a = -1;
      secs.forEach((s, i) => { const r = s.getBoundingClientRect(); if (r.top <= mid && r.bottom > mid) a = i; });
      setActive(a);
      const en = document.getElementById("enter");
      setHide(!!en && en.getBoundingClientRect().top < window.innerHeight * 0.5);
    };
    const on = () => { if (!raf) raf = requestAnimationFrame(measure); };
    window.addEventListener("scroll", on, { passive: true });
    window.addEventListener("resize", on);
    on();
    return () => { window.removeEventListener("scroll", on); window.removeEventListener("resize", on); cancelAnimationFrame(raf); };
  }, []);
  return (
    <nav aria-label="Chapters" className={`fixed top-1/2 right-4 z-30 hidden -translate-y-1/2 flex-col items-end gap-0 transition-opacity duration-[240ms] lg:flex ${hide ? "pointer-events-none opacity-0" : ""}`}>
      {Array.from({ length: count }, (_, i) => (
        <a key={i} href={`#ch-${i + 1}`} aria-label={`${String(i + 1).padStart(2, "0")} ${labels[i]}`} aria-current={i === active ? "true" : undefined} className="group relative flex h-6 w-8 items-center justify-end">
          <span className="t-meta pointer-events-none absolute right-8 bg-paper px-1.5 whitespace-nowrap text-ink opacity-0 transition-opacity duration-[120ms] group-hover:opacity-100 group-focus-visible:opacity-100">{String(i + 1).padStart(2, "0")} · {labels[i]}</span>
          <span className={`block transition-all duration-[240ms] ${i === active ? "h-[2px] w-4 bg-ink" : "h-px w-2 bg-ghost group-hover:w-3 group-hover:bg-ink"}`} />
        </a>
      ))}
    </nav>
  );
}
