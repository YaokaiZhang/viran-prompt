"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { Alert } from "@/data/sim";
import { SignalTag } from "@/components/shared/Signal";
import { Term } from "@/components/shared/Term";
import { Gauge } from "@/components/shared/bits";
import { eur } from "@/lib/motion";
import { useReducedMotion } from "@/lib/hooks";

/** EV as a horizontal funnel: 6 rows, linear scale, each step drawn 120ms after the previous. */
export function EVWaterfall({ a }: { a: Alert }) {
  const reduced = useReducedMotion();
  const [go, setGo] = useState(false);
  useEffect(() => {
    setGo(false);
    const id = requestAnimationFrame(() => requestAnimationFrame(() => setGo(true)));
    return () => cancelAnimationFrame(id);
  }, [a.id]);
  const v0 = a.value, v1 = v0 * a.margin, v2 = v1 * a.pWin, v3 = v2 * a.pTender, v4 = a.ev;
  const rows = [
    { label: "CONTRACT VALUE", v: v0 },
    { label: `× YOUR MARGIN ${Math.round(a.margin * 100)}%`, v: v1 },
    { label: `× WIN CHANCE ${Math.round(a.pWin * 100)}%`, v: v2 },
    { label: `× TENDER CHANCE ${Math.round(a.pTender * 100)}%`, v: v3 },
    { label: `− COST OF BIDDING`, v: v4, cost: a.bidCost },
    { label: "= EXPECTED €", v: v4, final: true },
  ];
  return (
    <div role="img" aria-label={`Expected value: ${eur(v0)} value × ${Math.round(a.margin * 100)}% margin × ${Math.round(a.pWin * 100)}% win × ${Math.round(a.pTender * 100)}% tender − ${eur(a.bidCost)} bid cost = ${eur(v4)}`} className="flex flex-col gap-1.5">
      {rows.map((r, i) => {
        const w = Math.max(0.004, Math.abs(r.v) / v0);
        const neg = r.final && r.v < 0;
        return (
          <div key={i} className="grid h-6 grid-cols-[176px_1fr_64px] items-center gap-3" aria-hidden="true">
            <span className={`t-meta whitespace-nowrap ${r.final ? "text-ink" : "text-ink-2"}`}>{r.label}</span>
            <span className="relative h-full">
              <span
                className={`absolute inset-y-1 left-0 block ${r.final ? (neg ? "hatch-stop border border-stop" : "bg-flow-bright") : "bg-ghost"}`}
                style={{
                  width: `${w * 100}%`,
                  minWidth: 2,
                  transformOrigin: "left",
                  transform: go || reduced ? "scaleX(1)" : "scaleX(0)",
                  transition: reduced ? "none" : `transform 420ms cubic-bezier(0.22,1,0.36,1) ${i * 120}ms`,
                }}
              />
            </span>
            <span className={`mono text-right text-[13px] ${r.final ? (neg ? "text-stop" : "font-medium text-flow") : ""}`}>{r.cost !== undefined ? `−${eur(r.cost)}` : eur(r.v, i === 0 ? 1 : undefined)}</span>
          </div>
        );
      })}
    </div>
  );
}

/** Detail drawer (right, 480px) / bottom sheet (phone). Focus-trapped; Esc closes and returns focus. */
export function AlertDrawer({ alert, onClose, returnTo }: { alert: Alert | null; onClose: () => void; returnTo: HTMLElement | null }) {
  const [shown, setShown] = useState<Alert | null>(alert);
  const panel = useRef<HTMLDivElement>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const open = !!alert;
  const [checked, setChecked] = useState<Record<string, boolean>>({});

  useEffect(() => { if (alert) setShown(alert); }, [alert]);
  // lock the page behind while the drawer is open, so the wheel scrolls the drawer only
  useEffect(() => {
    if (!open) return;
    const html = document.documentElement;
    const prev = html.style.overflow;
    const gap = window.innerWidth - html.clientWidth;
    html.style.overflow = "hidden";
    if (gap > 0) document.body.style.paddingRight = `${gap}px`;
    return () => { html.style.overflow = prev; document.body.style.paddingRight = ""; };
  }, [open]);
  useEffect(() => {
    if (open) {
      const t = setTimeout(() => closeBtn.current?.focus(), 60);
      return () => clearTimeout(t);
    }
    returnTo?.focus?.();
  }, [open, returnTo]);

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") { e.stopPropagation(); onClose(); return; }
    if (e.key !== "Tab" || !panel.current) return;
    const f = Array.from(panel.current.querySelectorAll<HTMLElement>('a[href], button, input, [tabindex]:not([tabindex="-1"])')).filter((x) => !x.hasAttribute("disabled"));
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  };

  const a = shown;
  return (
    <>
      <div
        aria-hidden="true"
        onClick={onClose}
        className={`fixed inset-0 z-40 bg-paper/60 transition-opacity duration-[420ms] ${open ? "opacity-100" : "pointer-events-none opacity-0"}`}
      />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={a ? `${a.buyer} detail` : "Alert detail"}
        inert={!open}
        onKeyDown={onKey}
        className={`fixed z-50 flex flex-col bg-paper transition-transform duration-[520ms] ease-[var(--ease-cover)] motion-reduce:transition-none max-md:inset-x-0 max-md:bottom-0 max-md:h-[92svh] max-md:border-t max-md:border-ink md:inset-y-0 md:right-0 md:w-[480px] md:border-l md:border-ink ${open ? "translate-x-0 translate-y-0" : "max-md:translate-y-full md:translate-x-full"}`}
      >
        {a && (
          <>
          <div key={a.id} className="flex min-h-0 flex-1 flex-col gap-7 overflow-y-auto overscroll-contain p-6 md:p-8">
            <div className="flex items-start justify-between gap-4">
              <div className="flex flex-wrap items-center gap-2">
                {a.signals.map((k) => <SignalTag key={k} k={k} />)}
                <span className="t-meta text-ink-2">Tender in ~{a.lead} months</span>
              </div>
              <button ref={closeBtn} type="button" onClick={onClose} className="tap t-label -mt-1 h-8 border border-ink px-3 hover:bg-wash">Close</button>
            </div>
            <div>
              <h2 className="t-display-sm text-[clamp(30px,2.8vw,42px)]">
                {a.buyer.split(" ").slice(0, -1).join(" ")} <span className="whitespace-nowrap">{a.buyer.split(" ").slice(-1)}</span>
              </h2>
              <p className="t-body mt-2 text-ink-2">{a.category}</p>
              <p className="mt-4 border-l-2 border-flow pl-3 text-[14px] leading-snug">
                <span className="t-meta mr-2 text-flow">Why</span>{a.why}
              </p>
            </div>
            <section aria-label="Expected value">
              <div className="mb-3 flex items-baseline justify-between">
                <p className="t-meta text-ink-2"><Term k="EXPECTED €" align="left">€ you can expect to win</Term></p>
                <p className="t-fig text-flow">{eur(a.ev)}</p>
              </div>
              <EVWaterfall a={a} />
            </section>
            <section aria-label="Funding pot" className="flex items-center gap-6 border-t border-line pt-6">
              <div className="flex w-[128px] shrink-0 flex-col items-center">
                <Gauge value={a.pot.spentPct / 100} size={128} label={`${a.pot.name}: ${a.pot.spentPct}% spent`} />
                <p className="t-meta -mt-2 text-ink-2">{a.pot.type === "FRAMEWORK CAP" ? "of limit used" : "already spent"}</p>
              </div>
              <div className="min-w-0">
                <p className="t-meta text-ink-2">{a.pot.type === "FRAMEWORK CAP" ? "Triggered by" : "Paid from"}</p>
                <p className="t-h3 mt-1">{a.pot.name}</p>
                <p className="mono mt-3 text-[13px]">{eur(a.pot.balance)} left of {eur(a.pot.original)}</p>
                <p className="mono mt-1 text-[13px] text-ink-2">{a.pot.deadline ? (a.pot.deadline.startsWith("ENDS") ? `Contract ends ${a.pot.deadline.slice(5)}` : `Spend by ${a.pot.deadline}`) : "No spend-by date"}</p>
              </div>
            </section>
            <section aria-label="Do now" className="border-t border-line pt-6">
              <p className="t-meta text-ink-2">Do now</p>
              <ul className="mt-2">
                {a.actions.slice(0, 3).map((x) => {
                  const id = `${a.id}-${x}`;
                  return (
                    <li key={x} className="border-b border-line">
                      <label className="flex min-h-11 cursor-pointer items-center gap-3 py-2">
                        <input type="checkbox" checked={!!checked[id]} onChange={() => setChecked((c) => ({ ...c, [id]: !c[id] }))} className="size-[18px] accent-ink" />
                        <span className={`t-body ${checked[id] ? "text-ink-2 line-through" : ""}`}>{x}</span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            </section>
          </div>
          <Link href={`/ledger/${a.slug}`} className="t-display-sm group flex h-[72px] shrink-0 items-center justify-between border-t border-ink bg-paper px-6 text-[26px] hover:bg-wash md:px-8">
            See the buyer&apos;s funds <span aria-hidden="true" className="transition-transform duration-[240ms] group-hover:translate-x-2">→</span>
          </Link>
          </>
        )}
      </div>
    </>
  );
}
