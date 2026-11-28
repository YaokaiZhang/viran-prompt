"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useMedia, useReducedMotion, useScrollProgress } from "@/lib/hooks";
import Link from "next/link";
import { PhoneCtx } from "./Stage";

/**
 * Sticky scroll chapter (4.0). The outer section is tall; the inner frame sticks for 100svh.
 * `p` (0..1) is the scroll progress through the section and drives the visual, reversibly.
 * Text reveals once on first entry. Reduced motion: not sticky, p = 1.
 */
export function Chapter({
  id,
  index,
  kicker,
  title,
  sentence,
  steps,
  note,
  gate,
  link,
  visual,
}: {
  id: string;
  index: number;
  kicker: string;
  title: string;
  sentence: string;
  steps?: string[];
  /** Small corner label for illustrative / simulated parts of the visual. */
  note?: string;
  /** First chapter: waits for the cover to lift before revealing. */
  gate?: boolean;
  /** Optional small link under the sentence. */
  link?: { href: string; label: string };
  visual: (p: number) => ReactNode;
}) {
  const outer = useRef<HTMLElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const p = useScrollProgress(outer);
  const phone = useMedia("(max-width: 1023px)", false);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setShown(true); io.disconnect(); } }, { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const n = steps?.length ?? 0;
  const active = n ? Math.min(n - 1, Math.floor(p * n * 0.999)) : -1;
  const num = String(index).padStart(2, "0");

  return (
    <section
      id={id}
      ref={outer}
      data-chapter={index}
      aria-labelledby={`${id}-title`}
      className={`relative border-t border-ink ${reduced ? "" : "h-[140svh] lg:h-[150svh]"}`}
    >
      <div
        ref={frame}
        data-shown={shown ? "" : undefined}
        data-gate={gate ? "" : undefined}
        className={`reveal page grid h-[100svh] min-h-[560px] grid-rows-[auto_minmax(0,1fr)_auto] gap-4 pt-6 pb-6 md:pt-10 md:pb-10 lg:grid-cols-12 lg:grid-rows-1 lg:gap-6 ${reduced ? "" : "sticky top-0"}`}
      >
        <div className="relative flex flex-col lg:col-span-5 lg:justify-center">
          <p className="reveal-fade t-meta text-ink-2 lg:absolute lg:top-0 lg:left-0">
            <span className="text-ink">{num}</span> / {kicker}
          </p>
          <div className="mt-4 lg:mt-0">
            <h2 id={`${id}-title`} tabIndex={-1} className="t-display-sm outline-none">
              {title.split("\n").map((l) => (
                <span key={l} className="mask"><span className="reveal-rise block">{l}</span></span>
              ))}
            </h2>
            <p className="reveal-fade t-lead mt-4 max-w-[34ch] text-ink-2 md:mt-6" style={{ ["--d" as string]: "200ms" }}>{sentence}</p>
            {link && (
              <Link href={link.href} className="reveal-fade t-meta mt-4 inline-flex min-h-11 items-center underline underline-offset-4 hover:text-ink-2" style={{ ["--d" as string]: "260ms" }}>{link.label}</Link>
            )}
            {steps && (
              <ol className="reveal-fade mt-8 hidden max-w-[34ch] lg:block" style={{ ["--d" as string]: "320ms" }} aria-label="Steps">
                {steps.map((s, i) => (
                  <li key={s} aria-current={i === active ? "step" : undefined} className={`t-label flex gap-4 border-t border-line py-3 transition-colors duration-[240ms] ${i === active ? "text-ink" : "text-mute"}`}>
                    <span className="mono w-5 shrink-0 text-[11px]">{String(i + 1).padStart(2, "0")}</span>
                    {s}
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>
        <div className="relative min-h-0 self-stretch lg:col-span-7 lg:self-center">
          <div className="relative h-full w-full lg:h-[72svh]">
            <PhoneCtx.Provider value={phone}>{visual(p)}</PhoneCtx.Provider>
          </div>
          {note && <p className="t-meta absolute top-0 right-0 text-ink-2 max-lg:hidden">{note}</p>}
        </div>
        {(steps || note) && (
          <p className="t-label flex items-center justify-between gap-3 border-t border-line pt-3 lg:hidden" aria-hidden="true">
            {steps ? <span><span className="mono mr-2 text-[11px] text-ink-2">{String(active + 1).padStart(2, "0")}</span>{steps[active]}</span> : <span />}
            {note && <span className="t-meta text-ink-2">{note}</span>}
          </p>
        )}
      </div>
    </section>
  );
}

/** Fixed right-edge chapter ticks (desktop). */
export function ProgressRail({ count }: { count: number }) {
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
        <a
          key={i}
          href={`#ch-${i + 1}`}
          aria-label={`Chapter ${i + 1}`}
          aria-current={i === active ? "true" : undefined}
          className="flex h-6 w-8 items-center justify-end"
        >
          <span className={`block transition-all duration-[240ms] ${i === active ? "h-[2px] w-4 bg-ink" : "h-px w-2 bg-ghost"}`} />
        </a>
      ))}
    </nav>
  );
}
