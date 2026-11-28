"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useMedia, useReducedMotion, useWebGL } from "@/lib/hooks";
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
  const gl = useWebGL();
  const labels = {
    deadline: useRef<HTMLDivElement>(null),
    balance: useRef<HTMLDivElement>(null),
    balanceText: useRef<HTMLSpanElement>(null),
    burn: useRef<HTMLDivElement>(null),
    tender: useRef<HTMLDivElement>(null),
  };
  const three = gl === true && !reduced;
  const [ready, setReady] = useState(false);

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
          {!ready && (
            <div className="cover-jar-ph pointer-events-none absolute" aria-hidden="true">
              <Jar fill={0.85} state="drawing" width={200} height={270} />
            </div>
          )}
          <CoverScene phone={phone} labels={labels} onPhase={setPhase} playing={!gone} fast={fast} onReady={() => setReady(true)} />
          <div ref={labels.deadline} className="pin max-md:!hidden" data-side="right" data-tone="ink"><i /><b /><span className="t-meta">Must be spent by {FACTS.rrf.paymentsDue}</span></div>
          <div ref={labels.balance} className="pin" data-tone="ink"><i /><b /><span ref={labels.balanceText} className="t-meta">€70M left to spend</span></div>
          <div ref={labels.burn} className="pin max-md:!hidden" data-side="right" data-tone="ink"><i /><b /><span className="t-meta">Spending ~€9M a month</span></div>
          <div ref={labels.tender} className="pin" data-side="up" data-tone="flow"><i /><b /><span className="t-meta">Tenders, months ahead</span></div>
        </div>
      ) : gl === false || reduced ? (
        <div className="absolute inset-x-0 top-[50%] mx-auto w-[44vw] max-w-[220px] md:top-[18%] md:left-[52%] md:mx-0 md:w-[22vw] md:max-w-[340px]">
          <Jar fill={0.62} state="drawing" width={200} height={270} label="A glass jar of coins, about two thirds full" />
        </div>
      ) : null}

      {/* corner meta */}
      <p className="t-label absolute top-4 left-4 md:top-12 md:left-12">Drawdown <span className="t-meta ml-2 text-ink-2">Viran PromptHack 05</span></p>
      <p aria-live="polite" className={`t-meta absolute top-12 left-1/2 hidden -translate-x-1/2 transition-colors duration-[240ms] md:block ${empty ? "text-stop" : "text-ink"}`}>
        {reduced ? "A buyer's fund of public money" : phase === "EMPTY" ? "⊘ Fund empty: no more tenders here" : phase === "FILLING" ? "A buyer receives public money ···" : "The money leaves as tenders ···"}
      </p>
      <p className="t-meta absolute top-4 right-4 md:top-12 md:right-12">EU public tenders · {FACTS.viran.countries} countries</p>
      <p className="t-meta absolute bottom-4 left-4 inline-flex h-6 items-center border border-ink px-2 text-ink md:bottom-12 md:left-12">Simulated data · {FACTS.viran.tenders.toLocaleString("en-US")} real tenders indexed</p>

      {/* headline */}
      <div className="pointer-events-none absolute top-[12svh] left-4 right-4 md:top-[20svh] md:left-12">
        <h1 className="t-display-xl max-w-[9ch] [font-size:clamp(40px,min(9.5vw,11.2svh),168px)] max-md:[font-size:min(11vw,5.4svh)]">
          {LINES.map((l, i) => (
            <span key={l} className="cover-line" style={{ ["--i" as string]: i }}><span>{l}</span></span>
          ))}
        </h1>
        <p className="cover-fade t-lead mt-6 max-w-[36ch] text-ink-2 max-md:hidden md:mt-8" style={{ ["--d" as string]: "560ms" }}>
          Follow the money.<br />Win before the tender drops.
        </p>
        <p className="sr-only">A pot of committed public money fills, drains into tender notices, and goes empty: that is when to stop bidding.</p>
      </div>

      {/* call to action: the big button opens the product; the story is one quiet step away */}
      <div className="absolute right-4 bottom-10 left-4 flex flex-col items-end md:right-12 md:bottom-[84px]">
        <p className="cover-fade t-body mb-3 text-right text-ink max-md:max-w-[40ch] max-md:text-[13px] max-md:leading-snug md:mb-4 md:whitespace-nowrap" style={{ ["--d" as string]: "640ms" }}>
          For suppliers: tenders months before they are published, ranked by the € you can expect to win.
        </p>
        <Link
          href="/app"
          onPointerEnter={(e) => e.pointerType === "mouse" && setFast(true)}
          onPointerLeave={() => setFast(false)}
          className="enter-btn cover-fade flex items-center gap-[0.18em] text-right"
          style={{ ["--d" as string]: "760ms" }}
          aria-label="Open the bid book"
        >
          <span className="enter-text t-enter block whitespace-nowrap [font-size:clamp(38px,min(7.2vw,9svh),132px)] max-md:[font-size:min(9.6vw,5svh)]">Open the bid book</span>
          <span className="enter-arrow" aria-hidden="true">→</span>
        </Link>
        <button type="button" onClick={enter} className="cover-fade t-label mt-4 inline-flex h-11 items-center gap-3 border border-ink px-4 hover:bg-ink hover:text-paper md:mt-5" style={{ ["--d" as string]: "860ms" }} data-ink="">
          See how it works in 8 steps <span aria-hidden="true">↓</span>
        </button>
      </div>
    </section>
  );
}
