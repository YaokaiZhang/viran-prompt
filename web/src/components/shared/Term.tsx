"use client";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { GLOSSARY, SIGNALS } from "@/data/sim";
import { SignalIcon } from "./Signal";

/** Tooltip box (wash bg, 1px ink, mono 12px, no arrow). */
function Tip({ id, text, align = "center", show }: { id: string; text: string; align?: "left" | "center" | "right"; show: boolean }) {
  const pos = align === "left" ? "left-0" : align === "right" ? "right-0" : "left-1/2 -translate-x-1/2";
  return (
    <span
      id={id}
      role="tooltip"
      className={`pointer-events-none absolute top-full z-50 mt-2 w-max max-w-[260px] border border-ink bg-wash px-2 py-1.5 text-left font-[family-name:var(--font-mono)] text-[12px] leading-snug font-normal tracking-normal whitespace-normal text-ink normal-case transition-opacity duration-[120ms] ${pos} ${show ? "opacity-100" : "opacity-0"}`}
    >
      {text}
    </span>
  );
}

/** A jargon term with a hover / focus / tap definition. */
export function Term({ k, children, align }: { k: keyof typeof GLOSSARY | string; children?: ReactNode; align?: "left" | "center" | "right" }) {
  const id = useId();
  const [show, setShow] = useState(false);
  const text = GLOSSARY[k] ?? k;
  return (
    <span className="relative inline-flex">
      <button
        type="button"
        aria-describedby={id}
        onMouseEnter={() => setShow(true)}
        onMouseLeave={() => setShow(false)}
        onFocus={() => setShow(true)}
        onBlur={() => setShow(false)}
        onClick={(e) => { e.stopPropagation(); setShow((s) => !s); }}
        className="cursor-help underline decoration-ink-2 decoration-dotted decoration-[1.5px] underline-offset-[4px] [font:inherit] [letter-spacing:inherit] [text-transform:inherit] hover:decoration-ink"
      >
        {children ?? k}
      </button>
      <Tip id={id} text={text} align={align} show={show} />
    </span>
  );
}

/** "? KEY" popover: every signal and term in one compact list. */
export function Legend({ terms = ["EXPECTED €", "CHANCE", "WIN CHANCE", "PUBLISHED IN", "WHY NOW", "BUYER CODES"], align = "right" }: { terms?: string[]; align?: "left" | "right" }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    const off = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", off);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", off); document.removeEventListener("keydown", esc); };
  }, [open]);
  return (
    <div ref={ref} className="relative shrink-0">
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)}
        className={`tap t-label inline-flex h-7 items-center gap-1.5 border border-ink px-2.5 ${open ? "bg-ink text-paper" : "hover:bg-wash"}`} data-ink={open ? "" : undefined}>
        <span aria-hidden="true" className="mono">?</span> Key
      </button>
      {open && (
        <div id={id} role="dialog" aria-label="Key" className={`tip-in absolute top-full z-50 mt-2 max-h-[min(70vh,560px)] w-[min(380px,calc(100vw-32px))] overflow-y-auto overscroll-contain border border-ink bg-paper p-4 ${align === "right" ? "right-0" : "left-0"}`}>
          <p className="t-meta text-ink-2">Signals</p>
          <ul className="mt-2 flex flex-col gap-2">
            {SIGNALS.map((s) => (
              <li key={s.key} className="grid grid-cols-[18px_1fr] gap-2 text-[13px] leading-snug">
                <SignalIcon k={s.key} size={12} className="mt-0.5" />
                <span><span className="t-label">{s.label}</span> <span className="text-ink-2">{s.tip}</span></span>
              </li>
            ))}
          </ul>
          <p className="t-meta mt-4 text-ink-2">Terms</p>
          <dl className="mt-2 flex flex-col gap-1.5">
            {terms.map((t) => (
              <div key={t} className="grid grid-cols-[104px_1fr] gap-2 text-[13px] leading-snug">
                <dt className="mono font-medium">{t}</dt>
                <dd className="text-ink-2">{GLOSSARY[t]}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </div>
  );
}
