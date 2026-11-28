"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { Alert } from "@/data/sim";
import { SignalTag } from "@/components/shared/Signal";
import { Gauge } from "@/components/shared/bits";
import { eur } from "@/lib/motion";
import { useReducedMotion } from "@/lib/hooks";

/** EV decomposition (432x180). Square-root scale so the small terms stay visible. */
export function EVWaterfall({ a }: { a: Alert }) {
  const reduced = useReducedMotion();
  const [go, setGo] = useState(false);
  useEffect(() => {
    setGo(false);
    const id = requestAnimationFrame(() => requestAnimationFrame(() => setGo(true)));
    return () => cancelAnimationFrame(id);
  }, [a.id]);
  const v0 = a.value, v1 = v0 * a.margin, v2 = v1 * a.pWin, v3 = v2 * a.pTender, v4 = a.ev;
  const steps = [
    { op: "", term: "VALUE", from: 0, to: v0 },
    { op: "×", term: "MARGIN", from: v0, to: v1 },
    { op: "×", term: "P(WIN)", from: v1, to: v2 },
    { op: "×", term: "P(TENDER)", from: v2, to: v3 },
    { op: "−", term: "BID COST", from: v3, to: v4 },
    { op: "=", term: "EV", from: 0, to: v4 },
  ];
  const base = 132, maxH = 104;
  const h = (v: number) => Math.sqrt(Math.max(0, v) / v0) * maxH;
  const bw = 46, gap = (432 - 12 - bw * 6) / 5;
  return (
    <svg viewBox="0 0 432 180" width="100%" role="img" aria-label={`Expected value: ${eur(v0)} value × ${Math.round(a.margin * 100)}% margin × ${Math.round(a.pWin * 100)}% win × ${Math.round(a.pTender * 100)}% tender − ${eur(a.bidCost)} bid cost = ${eur(v4)}`}>
      <text x={432} y={10} textAnchor="end" fontFamily="var(--font-mono)" fontSize="9" letterSpacing="1" fill="#3A3A3A">√ SCALE</text>
      <line x1={0} x2={432} y1={base} y2={base} stroke="#0A0A0A" strokeWidth={1} />
      {steps.map((s, i) => {
        const x = 6 + i * (bw + gap);
        const top = base - Math.max(h(s.from), h(s.to));
        const height = Math.max(1.5, Math.abs(h(s.to) - h(s.from)));
        const last = i === 5;
        const neg = last && s.to < 0;
        const fill = last ? (neg ? "url(#hatch-stop)" : "#1DBF73") : i === 0 ? "#0A0A0A" : "#C9C9C9";
        return (
          <g key={i}>
            {i > 0 && i < 5 && <line x1={x - gap} x2={x + bw} y1={base - h(s.from)} y2={base - h(s.from)} stroke="#C9C9C9" strokeDasharray="2 2" strokeWidth={1} />}
            <rect
              x={x}
              y={neg ? base : top}
              width={bw}
              height={neg ? 8 : height}
              fill={fill}
              stroke={neg ? "#D23A1E" : "none"}
              style={{
                transformBox: "fill-box",
                transformOrigin: last ? "bottom" : "top",
                transform: go || reduced ? "scaleY(1)" : "scaleY(0)",
                transition: reduced ? "none" : `transform 420ms cubic-bezier(0.22,1,0.36,1) ${i * 120}ms`,
              }}
            />
            <text x={x + bw / 2} y={(neg ? base : top) - 6} textAnchor="middle" fontFamily="var(--font-mono)" fontSize="10" fontWeight={last ? 500 : 400} fill={last ? (neg ? "#D23A1E" : "#0E8A57") : "#0A0A0A"}
              style={{ opacity: go || reduced ? 1 : 0, transition: reduced ? "none" : `opacity 240ms linear ${i * 120 + 300}ms` }}>
              {i === 0 ? eur(s.to, 1) : eur(s.to)}
            </text>
            <text x={x + bw / 2} y={base + 16} textAnchor="middle" fontFamily="var(--font-mono)" fontSize="10" fill="#3A3A3A">{s.op || " "}</text>
            <text x={x + bw / 2} y={base + 30} textAnchor="middle" fontFamily="var(--font-mono)" fontSize="8.5" letterSpacing="0.6" fill="#3A3A3A">{s.term}</text>
          </g>
        );
      })}
    </svg>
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
        className={`fixed inset-0 z-40 bg-ink/15 transition-opacity duration-[420ms] ${open ? "opacity-100" : "pointer-events-none opacity-0"}`}
      />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={a ? `${a.buyer} detail` : "Alert detail"}
        inert={!open}
        onKeyDown={onKey}
        className={`fixed z-50 flex flex-col overflow-y-auto bg-paper transition-transform duration-[520ms] ease-[var(--ease-cover)] motion-reduce:transition-none max-md:inset-x-0 max-md:bottom-0 max-md:h-[92svh] max-md:border-t max-md:border-ink md:inset-y-0 md:right-0 md:w-[480px] md:border-l md:border-ink ${open ? "translate-x-0 translate-y-0" : "max-md:translate-y-full md:translate-x-full"}`}
      >
        {a && (
          <div key={a.id} className="flex flex-col gap-8 p-6 md:p-8">
            <div className="flex items-start justify-between gap-4">
              <div className="flex flex-wrap items-center gap-2">
                {a.signals.map((k) => <SignalTag key={k} k={k} />)}
                <span className="t-meta text-ink-2">~{a.lead} MO</span>
              </div>
              <button ref={closeBtn} type="button" onClick={onClose} className="tap t-label -mt-1 h-8 border border-ink px-3 hover:bg-wash">Close</button>
            </div>
            <div>
              <h2 className="t-display-sm text-[clamp(30px,2.8vw,42px)]">
                {a.buyer.split(" ").slice(0, -1).join(" ")} <span className="whitespace-nowrap">{a.buyer.split(" ").slice(-1)}</span>
              </h2>
              <p className="t-body mt-2 text-ink-2">{a.category}</p>
            </div>
            <section aria-label="Expected value">
              <div className="mb-3 flex items-baseline justify-between">
                <p className="t-meta text-ink-2">Expected value</p>
                <p className="t-fig text-flow">{eur(a.ev)}<span className="ml-1 text-[0.6em]" aria-hidden="true">↓</span></p>
              </div>
              <EVWaterfall a={a} />
            </section>
            <section aria-label="Funding pot" className="flex items-center gap-6 border-t border-line pt-6">
              <div className="w-[140px] shrink-0"><Gauge value={a.pot.spentPct / 100} size={140} sub="POT SPENT" label={`${a.pot.name}: ${a.pot.spentPct}% spent`} /></div>
              <div className="min-w-0">
                <p className="t-meta text-ink-2">Funded by</p>
                <p className="t-h3 mt-1">{a.pot.name}</p>
                <p className="mono mt-3 text-[13px]">DEADLINE {a.pot.deadline}</p>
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
            <Link href={`/ledger/${a.slug}`} className="t-display-sm group flex items-center justify-between border-t border-ink pt-6 text-[32px] hover:opacity-60">
              Open ledger <span aria-hidden="true" className="transition-transform duration-[240ms] group-hover:translate-x-2">→</span>
            </Link>
          </div>
        )}
      </div>
    </>
  );
}
