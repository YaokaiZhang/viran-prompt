"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useMedia, useReducedMotion } from "@/lib/hooks";
import { Jar } from "@/components/shared/Vessel";
import type { CoverPhase as Phase } from "@/components/three/CoverScene";

const CoverScene = dynamic(() => import("@/components/three/CoverScene"), { ssr: false });
import { FACTS } from "@/data/facts";

const KEY = "drawdown:entered";
/** Runs before paint: skip the cover for the rest of the session. */
export const SKIP_COVER = `try{if(sessionStorage.getItem("${KEY}")){var d=document.documentElement.dataset;d.entered="";d.lifted=""}}catch(e){}`;

const LINES = ["Every", "tender is", "money", "leaving", "a pot."];

/** Hero cover (3.1–3.3): the draining vessel. Enter lifts it away once per session. */
export function Cover() {
  const ref = useRef<HTMLElement>(null);
  const reduced = useReducedMotion();
  const [gone, setGone] = useState(false);
  const [skipped, setSkipped] = useState(false);
  const [phase, setPhase] = useState<Phase>("DRAINING");
  const [fast, setFast] = useState(false);
  const phone = useMedia("(max-width: 767px)", false);
  const [gl, setGl] = useState<boolean | null>(null);
  const labels = {
    deadline: useRef<HTMLDivElement>(null),
    balance: useRef<HTMLDivElement>(null),
    balanceText: useRef<HTMLSpanElement>(null),
    burn: useRef<HTMLDivElement>(null),
    tender: useRef<HTMLDivElement>(null),
  };
  useEffect(() => {
    import("@/components/three/core").then((m) => setGl(m.hasWebGL())).catch(() => setGl(false));
  }, []);
  const three = gl === true && !reduced;

  useEffect(() => {
    if (document.documentElement.dataset.entered !== undefined) setSkipped(true);
  }, []);

  const enter = useCallback(() => setGone(true), []);

  useEffect(() => {
    if (!gone) return;
    try { sessionStorage.setItem(KEY, "1"); } catch {}
    // land at the start of the story, whatever the page scroll was
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
    const dur = reduced ? 200 : 1000;
    const t1 = setTimeout(() => {
      document.documentElement.dataset.lifted = "";
      window.dispatchEvent(new Event("drawdown:lifted"));
    }, Math.max(0, dur - 150));
    const t2 = setTimeout(() => {
      document.documentElement.dataset.entered = "";
      setSkipped(true);
      window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
      document.getElementById("ch-1-title")?.focus({ preventScroll: true });
    }, dur);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [gone, reduced]);

  useEffect(() => {
    const el = ref.current;
    if (!el || gone || skipped) return;
    let y0: number | null = null;
    const onWheel = (e: WheelEvent) => { if (e.deltaY > 24) enter(); };
    // Some touch stacks never deliver touchmove while the root can't scroll, so check on touchend too.
    const onStart = (e: TouchEvent) => { y0 = e.touches[0]?.clientY ?? null; };
    const onMove = (e: TouchEvent) => { if (y0 != null && y0 - (e.touches[0]?.clientY ?? y0) > 50) enter(); };
    const onEnd = (e: TouchEvent) => { if (y0 != null && y0 - (e.changedTouches[0]?.clientY ?? y0) > 50) enter(); y0 = null; };
    let py: number | null = null;
    const onPDown = (e: PointerEvent) => { if (e.pointerType !== "mouse") py = e.clientY; };
    const onPUp = (e: PointerEvent) => { if (py != null && py - e.clientY > 50) enter(); py = null; };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowDown" || e.key === "PageDown" || (e.key === " " && !(e.target instanceof HTMLButtonElement))) { e.preventDefault(); enter(); }
    };
    el.addEventListener("wheel", onWheel, { passive: true });
    el.addEventListener("touchstart", onStart, { passive: true });
    el.addEventListener("touchmove", onMove, { passive: true });
    el.addEventListener("touchend", onEnd, { passive: true });
    el.addEventListener("pointerdown", onPDown);
    el.addEventListener("pointerup", onPUp);
    window.addEventListener("keydown", onKey);
    return () => {
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("touchstart", onStart);
      el.removeEventListener("touchmove", onMove);
      el.removeEventListener("touchend", onEnd);
      el.removeEventListener("pointerdown", onPDown);
      el.removeEventListener("pointerup", onPUp);
      window.removeEventListener("keydown", onKey);
    };
  }, [enter, gone, skipped]);

  if (skipped) return null;
  const empty = phase === "EMPTY";

  return (
    <section
      ref={ref}
      data-gone={gone ? "" : undefined}
      aria-hidden={gone || undefined}
      aria-label="Drawdown"
      className="cover fixed inset-0 z-50 touch-none overflow-hidden bg-paper"
    >
      {three ? (
        <div className="cover-fade absolute inset-0" style={{ ["--d" as string]: "200ms" }}>
          <CoverScene phone={phone} labels={labels} onPhase={setPhase} playing={!gone} fast={fast} />
          <div ref={labels.deadline} className="pin max-md:!hidden" data-side="right" data-tone="ink"><i /><b /><span className="t-meta">Deadline {FACTS.rrf.targetsDue}</span></div>
          <div ref={labels.balance} className="pin" data-side={phone ? "right" : "left"} data-tone="ink"><i /><b /><span ref={labels.balanceText} className="t-meta">Balance €71.4M</span></div>
          <div ref={labels.burn} className="pin max-md:!hidden" data-side="right" data-tone="ink"><i /><b /><span className="t-meta">Burn €2.1M / wk</span></div>
          <div ref={labels.tender} className="pin" data-side={phone ? "up" : "right"} data-tone="flow"><i /><b /><span className="t-meta">Tender ~ +6 mo</span></div>
        </div>
      ) : gl === false || reduced ? (
        <div className="absolute inset-x-0 top-[50%] mx-auto w-[44vw] max-w-[220px] md:top-[18%] md:left-[52%] md:mx-0 md:w-[22vw] md:max-w-[340px]">
          <Jar fill={0.62} state="drawing" width={200} height={270} label="A glass jar of coins, about two thirds full" />
        </div>
      ) : null}

      {/* corner meta */}
      <p className="t-meta absolute top-4 left-4 md:top-12 md:left-12">Drawdown // PromptHack 05</p>
      <p aria-live="polite" className={`t-meta absolute top-12 left-1/2 hidden -translate-x-1/2 transition-colors duration-[240ms] md:block ${empty ? "text-stop" : "text-ink"}`}>
        Pot 03 · {reduced ? "60%" : phase === "EMPTY" ? "Empty" : phase === "FILLING" ? "Filling ···" : "Draining ···"}
      </p>
      <p className="t-meta absolute top-4 right-4 md:top-12 md:right-12">EU · {FACTS.viran.countries} countries</p>
      <p className="t-meta absolute bottom-4 left-4 text-ink-2 md:bottom-12 md:left-12">Simulated · {FACTS.viran.tenders.toLocaleString("en-US")} tenders indexed</p>
      <p className="t-meta absolute right-12 bottom-12 hidden text-ink-2 md:block" aria-hidden="true">↓ Scroll</p>

      {/* headline */}
      <div className="pointer-events-none absolute top-[12svh] left-4 right-4 md:top-[20svh] md:left-12">
        <h1 className="t-display-xl max-w-[9ch] [font-size:clamp(46px,min(9.5vw,11.2svh),168px)]">
          {LINES.map((l, i) => (
            <span key={l} className="cover-line" style={{ ["--i" as string]: i }}><span>{l}</span></span>
          ))}
        </h1>
        <p className="cover-fade t-lead mt-6 max-w-[36ch] text-ink-2 md:mt-8" style={{ ["--d" as string]: "560ms" }}>
          Follow the money.<br />Win before the tender drops.
        </p>
        <p className="sr-only">A pot of committed public money fills, drains into tender notices, and goes empty: that is when to stop bidding.</p>
      </div>

      {/* enter */}
      <div className="absolute right-4 bottom-12 left-4 flex justify-end md:right-12 md:bottom-[88px]">
        <button
          type="button"
          onClick={enter}
          onPointerEnter={(e) => e.pointerType === "mouse" && setFast(true)}
          onPointerLeave={() => setFast(false)}
          className="enter-btn cover-fade text-right"
          style={{ ["--d" as string]: "760ms" }}
        >
          <span className="t-meta mb-3 block text-ink-2">Follow the money</span>
          <span className="enter-text t-enter block [font-size:clamp(48px,min(8.5vw,10svh),150px)]">
            Enter <br className="md:hidden" />ledger<span className="enter-dash" aria-hidden="true" />
          </span>
        </button>
      </div>
    </section>
  );
}
