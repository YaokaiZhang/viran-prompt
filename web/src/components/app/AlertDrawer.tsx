"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { RuleIcon, RuleTag } from "@/components/shared/Rule";
import { eur } from "@/lib/motion";
import { useReducedMotion } from "@/lib/hooks";
import { ASSUMPTIONS, BID_COST, countryName, fmtDate, fmtMoney, fmtMonth, fmtWindow, MARGIN, monthChances, RULE_NAME, sourceName, type Scored } from "@/lib/real";
import { TierTag } from "./Rows";

const pc = (v: number) => `${Math.round(v * 100)}%`;
const pc1 = (v: number) => `${(v * 100).toFixed(1)}%`;

/** Why: the rule terms that add up to the monthly chance, each as a bar. */
function ScoreTerms({ a }: { a: Scored }) {
  const max = Math.max(a.probability, a.score_terms.reduce((s, t) => s + t.weight, 0));
  return (
    <div className="flex flex-col gap-1.5">
      {a.score_terms.map((t, i) => (
        <div key={t.rule} className="grid h-6 grid-cols-[176px_1fr_56px] items-center gap-3">
          <span className="t-meta inline-flex items-center gap-1.5 whitespace-nowrap text-ink-2" title={RULE_NAME[t.rule]}><RuleIcon k={t.rule} size={10} />+ {t.label.replace(/\s*\(.*\)/, "")}</span>
          <span className="relative h-full"><span className="absolute inset-y-1 block bg-ghost" style={{ left: `${(a.score_terms.slice(0, i).reduce((s, x) => s + x.weight, 0) / max) * 100}%`, width: `${(t.weight / max) * 100}%`, minWidth: 2 }} /></span>
          <span className="mono text-right text-[13px]">{pc1(t.weight)}</span>
        </div>
      ))}
      <div className="grid h-6 grid-cols-[176px_1fr_56px] items-center gap-3 border-t border-line pt-1">
        <span className="t-meta whitespace-nowrap text-ink">= Chance per month</span>
        <span className="relative h-full"><span className="absolute inset-y-1 left-0 block bg-ink" style={{ width: `${(a.probability / max) * 100}%` }} /></span>
        <span className="mono text-right text-[13px] font-medium">{pc1(a.probability)}</span>
      </div>
      <p className="t-meta mt-1 text-ink-2">Over {a.months} month{a.months > 1 ? "s" : ""} → <span className="text-ink">{pc(a.pWindow)} chance</span> of a call in the window</p>
    </div>
  );
}

const MON3 = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

/** Chance per month for the next 9 months; the window is shaded, the peak month is labelled. */
function MonthChances({ a }: { a: Scored }) {
  const ms = monthChances(a);
  const inWin = (ym: string) => ym >= a.window.from && ym <= a.window.to;
  return (
    <div>
      <div role="img" aria-label={`Chance per month: ${ms.map(([m, p]) => `${fmtMonth(m)} ${pc(p)}`).join(", ")}`} className="grid h-[112px] items-end gap-1" style={{ gridTemplateColumns: `repeat(${ms.length}, minmax(0, 1fr))` }}>
        {ms.map(([m, p]) => {
          const peak = m === a.peak_month;
          return (
            <div key={m} aria-hidden="true" className={`flex h-full flex-col items-center justify-end gap-1 ${inWin(m) ? "bg-flow-wash" : ""}`}>
              <span className={`mono text-[11px] ${peak ? "font-medium text-flow" : "text-ink-2"}`}>{Math.round(p * 100)}</span>
              <span className={`block w-[62%] ${peak ? "bg-flow-bright" : "bg-ink"}`} style={{ height: `${Math.max(2, p * 72)}px` }} />
            </div>
          );
        })}
      </div>
      <div className="mt-1 grid gap-1 border-t border-ink pt-1" style={{ gridTemplateColumns: `repeat(${ms.length}, minmax(0, 1fr))` }} aria-hidden="true">
        {ms.map(([m]) => <span key={m} className={`mono text-center text-[10.5px] tracking-[1px] ${m === a.peak_month ? "text-flow" : "text-ink-2"}`}>{MON3[Number(m.slice(5)) - 1]}</span>)}
      </div>
      <p className="t-meta mt-2 text-ink-2">% chance of a call in each month · shaded = window · <span className="text-ink">{pc(a.pWindow)} chance</span> of at least one call in {fmtWindow(a.window)}</p>
    </div>
  );
}

/** Why: the model's top reasons, biggest first, each with its contribution to the score. */
function Reasons({ a }: { a: Scored }) {
  const rs = a.reasons ?? [];
  const max = Math.max(0.01, ...rs.map((r) => r.weight));
  if (!rs.length) return <p className="t-body text-ink-2">No single reason stands out: the score comes from the buyer&apos;s overall activity.</p>;
  return (
    <ol className="flex flex-col">
      {rs.map((r, i) => (
        <li key={i} className="grid grid-cols-[18px_1fr_56px_44px] items-start gap-3 border-b border-line py-2.5">
          <span className="mono pt-0.5 text-[12px] text-ink-2">{i + 1}</span>
          <span className="text-[14px] leading-snug [overflow-wrap:anywhere]">{r.text}</span>
          <span className="relative mt-1.5 h-2.5" title={`Adds ${r.weight.toFixed(2)} to the score (log-odds)`}><span className="absolute inset-y-0 left-0 block bg-ghost" style={{ width: `${(r.weight / max) * 100}%`, minWidth: 2 }} /></span>
          <span className="mono pt-0.5 text-right text-[12px] text-ink">+{r.weight.toFixed(2)}</span>
        </li>
      ))}
    </ol>
  );
}

/** Expected € as a horizontal funnel, each step drawn 120ms after the previous. */
export function EVWaterfall({ a }: { a: Scored }) {
  const reduced = useReducedMotion();
  const [go, setGo] = useState(false);
  useEffect(() => {
    setGo(false);
    const id = requestAnimationFrame(() => requestAnimationFrame(() => setGo(true)));
    return () => cancelAnimationFrame(id);
  }, [a.id]);
  if (a.valueUsed === null || a.ev === null) return <p className="t-body text-ink-2">No value published for this purchase, so no € estimate. Ranked by chance instead.</p>;
  const v0 = a.valueUsed, v1 = v0 * MARGIN, v2 = v1 * a.pWin, v3 = v2 * a.pWindow, v4 = a.ev;
  const rows = [
    { label: a.capped ? "VALUE (CAPPED)" : a.converted ? `VALUE (FROM ${a.currency})` : "VALUE", v: v0 },
    { label: `× YOUR MARGIN ${pc(MARGIN)}`, v: v1 },
    { label: `× WIN CHANCE ${pc(a.pWin)}`, v: v2, note: a.bidsKnown ? `${a.bidsUsed} bid${a.bidsUsed > 1 ? "s" : ""} last time, + you` : `bids not published: ${a.bidsUsed} assumed, + you` },
    { label: `× CHANCE IN WINDOW ${pc(a.pWindow)}`, v: v3 },
    { label: "− COST OF BIDDING", v: v4, cost: BID_COST },
    { label: "= EXPECTED €", v: v4, final: true },
  ];
  return (
    <div role="img" aria-label={`Expected value: ${eur(v0)} × ${pc(MARGIN)} margin × ${pc(a.pWin)} win × ${pc(a.pWindow)} chance − ${eur(BID_COST)} = ${eur(v4)}`} className="flex flex-col gap-1.5">
      {rows.map((r, i) => {
        const w = Math.max(0.004, Math.abs(r.v) / v0);
        const neg = r.final && r.v < 0;
        return (
          <div key={i} aria-hidden="true">
            <div className="grid h-6 grid-cols-[176px_1fr_64px] items-center gap-3">
              <span className={`t-meta whitespace-nowrap ${r.final ? "text-ink" : "text-ink-2"}`}>{r.label}</span>
              <span className="relative h-full">
                <span
                  className={`absolute inset-y-1 left-0 block ${r.final ? (neg ? "hatch-stop border border-stop" : "bg-flow-bright") : "bg-ghost"}`}
                  style={{ width: `${w * 100}%`, minWidth: 2, transformOrigin: "left", transform: go || reduced ? "scaleX(1)" : "scaleX(0)", transition: reduced ? "none" : `transform 420ms cubic-bezier(0.22,1,0.36,1) ${i * 120}ms` }}
                />
              </span>
              <span className={`mono text-right text-[13px] ${r.final ? (neg ? "text-stop" : "font-medium text-flow") : ""}`}>{r.cost !== undefined ? `−${eur(r.cost)}` : eur(r.v, i === 0 ? 1 : undefined)}</span>
            </div>
            {r.note && <p className="t-meta -mt-0.5 mb-0.5 pl-0 text-mute normal-case tracking-normal">{r.note}</p>}
          </div>
        );
      })}
    </div>
  );
}

/** Detail drawer (right, 480px) / bottom sheet (phone). Focus-trapped; Esc closes and returns focus. */
export function AlertDrawer({ alert, onClose, returnTo }: { alert: Scored | null; onClose: () => void; returnTo: HTMLElement | null }) {
  const [shown, setShown] = useState<Scored | null>(alert);
  const panel = useRef<HTMLDivElement>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const open = !!alert;
  const [how, setHow] = useState(false);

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
                {a.tier && <TierTag t={a.tier} />}
                {a.rules.map((k) => <RuleTag key={k} k={k} />)}
              </div>
              <button ref={closeBtn} type="button" onClick={onClose} className="tap t-label -mt-1 h-8 border border-ink px-3 hover:bg-wash">Close</button>
            </div>
            <div>
              <h2 className="t-display-sm text-[clamp(26px,2.4vw,36px)] [overflow-wrap:anywhere]">{a.buyer}</h2>
              <p className="t-body mt-2 text-ink-2">{a.cpv_label} · {countryName(a.country)}</p>
              <dl className="mt-5 grid grid-cols-[1.35fr_1.25fr_1fr] border-y border-line">
                <div className="py-3 pr-3"><dt className="t-meta text-ink-2">Expected</dt><dd className="mono mt-1 text-[13px] whitespace-nowrap">{fmtWindow(a.window)}{a.peak_month && <span className="block text-ink-2">peak {fmtMonth(a.peak_month)} · {pc(a.probability)}</span>}</dd></div>
                <div className="border-l border-line py-3 pl-3"><dt className="t-meta text-ink-2">Value</dt><dd className="mono mt-1 text-[13px]">{fmtMoney(a.value, a.currency)}{a.converted && a.valueEur !== null && <span className="block text-ink-2">≈ {eur(a.valueEur)}</span>}</dd></div>
                <div className="border-l border-line py-3 pl-3"><dt className="t-meta text-ink-2">Last award</dt><dd className="mono mt-1 text-[13px]">{a.last_award_bids !== null ? `${a.last_award_bids} bid${a.last_award_bids > 1 ? "s" : ""}` : "bids not published"}</dd></div>
              </dl>
            </div>
            {a.p_month ? (
              <>
                <section aria-label="Chance per month">
                  <p className="t-meta mb-3 text-ink-2">When · chance of a call, month by month</p>
                  <MonthChances a={a} />
                </section>
                <section aria-label="Why">
                  <p className="t-meta mb-1 text-ink-2">Why · top 3 reasons · weight = what each adds to the score</p>
                  <Reasons a={a} />
                  {a.rules.length > 0 && <p className="t-meta mt-2 text-mute normal-case tracking-normal">Old rules that also fire here: {a.rules.map((k) => RULE_NAME[k]).join(", ")}.</p>}
                </section>
              </>
            ) : (
              <section aria-label="Why">
                <p className="t-meta mb-3 text-ink-2">Why · each reason adds its measured hit rate</p>
                <ScoreTerms a={a} />
              </section>
            )}
            <section aria-label="Evidence" className="border-t border-line pt-6">
              <p className="t-meta text-ink-2">Evidence · public notices, all before today</p>
              <ol className="mt-2">
                {[...a.evidence].reverse().map((e, i) => (
                  <li key={i} className="grid grid-cols-[88px_1fr] gap-3 border-b border-line py-2.5">
                    <span className="mono pt-0.5 text-[12px] text-ink-2">{fmtDate(e.date)}</span>
                    <span className="min-w-0 text-[14px] leading-snug">
                      <span className="line-clamp-3 [overflow-wrap:anywhere]">{e.what}</span>
                      {e.url && <a href={e.url} target="_blank" rel="noreferrer" className="t-meta mt-1 inline-flex text-ink-2 underline underline-offset-4 hover:text-ink">{sourceName(e.notice_ref)} ↗</a>}
                    </span>
                  </li>
                ))}
              </ol>
            </section>
            <section aria-label="Expected value" className="border-t border-line pt-6">
              <div className="mb-3 flex items-baseline justify-between">
                <p className="t-meta text-ink-2">€ you can expect to win</p>
                <p className={`t-fig ${a.ev === null ? "text-mute" : a.ev < 0 ? "text-stop" : "text-flow"}`}>{a.ev === null ? "—" : eur(a.ev)}</p>
              </div>
              <EVWaterfall a={a} />
              <button type="button" aria-expanded={how} onClick={() => setHow((h) => !h)} className="tap t-meta mt-4 text-ink-2 underline underline-offset-4 hover:text-ink">{how ? "Hide" : "How we count"}</button>
              {how && (
                <ul className="mt-2 flex flex-col gap-1.5 border-l-2 border-line pl-3 text-[13px] leading-snug text-ink-2">
                  {ASSUMPTIONS.map((x) => <li key={x}>{x}</li>)}
                </ul>
              )}
            </section>
          </div>
          <Link href={`/ledger/${a.buyer_slug}`} className="t-display-sm group flex h-[72px] shrink-0 items-center justify-between border-t border-ink bg-paper px-6 text-[26px] hover:bg-wash md:px-8">
            See the buyer <span aria-hidden="true" className="transition-transform duration-[240ms] group-hover:translate-x-2">→</span>
          </Link>
          </>
        )}
      </div>
    </>
  );
}
