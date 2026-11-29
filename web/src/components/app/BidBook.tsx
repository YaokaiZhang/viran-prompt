"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import type { RuleKey } from "@/data/real";
import { PageHeader } from "./AppShell";
import { HorizonStrip, FORECAST_END, ymOf } from "./HorizonStrip";
import { TuneLine } from "@/components/story/visuals2";
import { BidHeader, BidRow, StopRow } from "./Rows";
import { AlertDrawer } from "./AlertDrawer";
import { usePresence, useFlip } from "./useFlip";
import { FlowIcon } from "@/components/shared/Signal";
import { RuleChip } from "@/components/shared/Rule";
import { Term } from "@/components/shared/Term";
import { EmptyState, Odometer } from "@/components/shared/bits";
import { eur } from "@/lib/motion";
import { REAL_META } from "@/data/real";
import { HORIZON, TUNE, TUNE_LEAD, ACTIVE_RULES, BID_COST, countryName, fmtMonth, MARGIN, monthIndex, RULE_SHORT, SCORED as ALERTS, STOPS, VALUE_CAP, type Scored } from "@/lib/real";

type Sort = "ev" | "lead" | "p";
const COUNTRIES = Array.from(new Set([...ALERTS, ...STOPS].map((a) => a.country))).sort();
const CATEGORIES = Array.from(new Set(ALERTS.map((a) => a.cpv_label))).sort();
const RULES = ACTIVE_RULES.filter((k) => ALERTS.some((a) => a.rules.includes(k)));
const RECORD = (REAL_META.sources as { record_notices?: number } | undefined)?.record_notices ?? 0;
const SOURCE_LINE = `${(RECORD / 1e6).toFixed(2)}M TED notices + the organisers' data · tested on ${HORIZON.n_test_months} past months`;
/** null expected € (no value published) sorts last, then by chance. */
const byEv = (a: Scored, b: Scored) => (b.ev ?? -Infinity) - (a.ev ?? -Infinity) || b.pWindow - a.pWindow;

function Select({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: [string, string][] }) {
  return (
    <label className="t-label relative flex h-11 shrink-0 items-center gap-2 text-ink-2">
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className="t-label h-8 max-w-[200px] appearance-none truncate border-b border-ink bg-transparent pr-5 text-ink">
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
      <span aria-hidden="true" className="pointer-events-none absolute right-0 text-[10px] text-ink">▾</span>
    </label>
  );
}

/** /app — the Bid book (5.1). */
export function BidBook() {
  const [signal, setSignal] = useState<RuleKey | null>(null);
  const [month, setMonth] = useState<string | null>(null);
  const [country, setCountry] = useState("ALL");
  const [category, setCategory] = useState("ALL");
  const [sort, setSort] = useState<Sort>("ev");
  const [hovered, setHovered] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [why, setWhy] = useState(false);
  const [formula, setFormula] = useState(false);
  // deep link: /app?alert=A001 (alert id) or ?alert=fi-abaf1563 (buyer slug) opens that alert's drawer
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("alert");
    if (!q) return;
    const hit = ALERTS.find((a) => a.id === q.toUpperCase() || a.buyer_slug === q.toLowerCase());
    if (hit) setOpenId(hit.id);
  }, []);
  const opener = useRef<HTMLElement | null>(null);

  const positives = useMemo(() => {
    const mi = month ? monthIndex(month) : null;
    const f = ALERTS.filter((a) => (!signal || a.rules.includes(signal)) && (country === "ALL" || a.country === country) && (category === "ALL" || a.cpv_label === category)
      && (mi === null || (monthIndex(a.window.from) <= mi && mi <= monthIndex(a.window.to))));
    const by: Record<Sort, (a: Scored, b: Scored) => number> = { ev: byEv, lead: (a, b) => a.lead - b.lead || byEv(a, b), p: (a, b) => b.pWindow - a.pWindow };
    return f.sort(by[sort]);
  }, [signal, country, category, sort, month]);
  // main list: alerts worth bidding on; below it, the ones that cost more than they win, then the ones with no value
  const worth = useMemo(() => positives.filter((a) => a.ev !== null && a.ev >= 0), [positives]);
  const losing = positives.filter((a) => a.ev !== null && a.ev < 0);
  const noValue = positives.filter((a) => a.ev === null);
  const stops = useMemo(() => STOPS.filter((s) => (country === "ALL" || s.country === country) && (category === "ALL" || s.cpv_label === category)), [country, category]);

  const list = usePresence(worth, (a) => a.id);
  const listRef = useRef<HTMLDivElement>(null);
  useFlip(listRef, list);
  // freeze the list height while rows leave / reorder, so the page doesn't jump
  const [minH, setMinH] = useState<number | undefined>(undefined);
  const lastH = useRef(0);
  useEffect(() => {
    const el = listRef.current;
    if (el) { setMinH(lastH.current || undefined); const t = setTimeout(() => { setMinH(undefined); lastH.current = el.offsetHeight; }, 440); return () => clearTimeout(t); }
  }, [worth]);
  useEffect(() => { if (listRef.current) lastH.current = listRef.current.offsetHeight; });
  // ranks are frozen for rows on their way out
  const rankMemo = useRef(new Map<string, number>());

  const total = worth.reduce((s, a) => s + (a.ev ?? 0), 0);
  const open = (id: string, el: Element) => { opener.current = el as HTMLElement; setOpenId(id); };
  const clear = () => { setSignal(null); setCountry("ALL"); setCategory("ALL"); setMonth(null); };
  const openAlert = ALERTS.find((a) => a.id === openId) ?? null;
  const ranks = new Map(rankMemo.current);
  [...worth, ...losing, ...noValue].forEach((a, i) => ranks.set(a.id, i + 1));
  rankMemo.current = ranks;

  return (
    <>
      <PageHeader
        kicker={SOURCE_LINE}
        title="Bid book"
        right={
          <div className="flex items-end gap-8 md:gap-12">
            <div>
              <p className="t-fig whitespace-nowrap text-flow" style={{ fontSize: 36 }}><FlowIcon kind="bid" className="mr-2" /><Odometer value={String(positives.length)} /> <span className="text-ink">tenders coming by {fmtMonth(ymOf(FORECAST_END))}</span></p>
              <button type="button" aria-expanded={formula} aria-controls="ev-formula" onClick={() => setFormula((v) => !v)} className="tap mt-2 inline-flex items-center gap-1 text-[15px] text-ink-2 underline underline-offset-4 hover:text-ink">
                Ranked by € you could earn · how <span aria-hidden="true" className="mono">{formula ? "−" : "+"}</span>
              </button>
            </div>
            <div><p className="t-fig whitespace-nowrap text-stop" style={{ fontSize: 36 }}><FlowIcon kind="stop" className="mr-2" /><Odometer value={String(stops.length)} /></p><p className="mt-2 text-[15px] text-ink-2">to skip</p></div>
          </div>
        }
      />

      {formula && (
        <div id="ev-formula" className="tip-in border-t border-ink bg-flow-wash">
          <p className="page flex flex-wrap items-center gap-x-2 gap-y-1 py-3 text-[15px]">
            <span className="font-medium text-flow">€ you could earn</span> = chance of the tender × your chance to win (1 in bidders + 1) × the buyer&apos;s last value (up to {eur(VALUE_CAP, 0)}) × your margin {Math.round(MARGIN * 100)}% − bid cost {eur(BID_COST)}
          </p>
        </div>
      )}

      <section aria-label="Horizon" className="border-t border-ink">
        <div className="page py-3">
          <div className="mb-1 flex items-baseline justify-between gap-4">
            <h2 className="text-[15px] text-ink-2">€ you could earn, by month</h2>
            {month
              ? <button type="button" onClick={() => setMonth(null)} className="tap t-meta text-flow underline underline-offset-4">Showing {fmtMonth(month)} · clear</button>
              : <span className="t-meta text-mute">Click a month to filter</span>}
          </div>
          <HorizonStrip alerts={positives} hovered={hovered} month={month} onMonth={setMonth} />
        </div>
      </section>

      <div className="border-t border-ink">
        <div className="page flex flex-col gap-3 py-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="scroll-x -mx-4 flex gap-2 px-4 py-2 md:mx-0 md:px-0" role="group" aria-label="Filter by reason">
            <RuleChip label="All" active={!signal} onClick={() => setSignal(null)} />
            {RULES.map((k) => <RuleChip key={k} k={k} label={RULE_SHORT[k]} active={signal === k} onClick={() => setSignal(signal === k ? null : k)} />)}
          </div>
          <div className="scroll-x -mx-4 flex items-center gap-6 px-4 md:mx-0 md:px-0">
            <Select label="Country" value={country} onChange={setCountry} options={[["ALL", "All"], ...COUNTRIES.map((c) => [c, countryName(c)] as [string, string])]} />
            <Select label="Category" value={category} onChange={setCategory} options={[["ALL", "All"], ...CATEGORIES.map((c) => [c, c] as [string, string])]} />
            <Select label="Sort" value={sort} onChange={(v) => setSort(v as Sort)} options={[["ev", "€ you could earn"], ["lead", "Soonest"], ["p", "Chance"]]} />
          </div>
        </div>
      </div>

      <div className="page grid gap-x-6 gap-y-10 border-t border-ink pt-4 pb-16 xl:grid-cols-12">
        <section aria-label="Ranked opportunities" className="xl:col-span-9">
          <details className="group mb-3">
            <summary className="tap flex h-10 cursor-pointer list-none items-center gap-2 text-[15px] text-ink-2 hover:text-ink [&::-webkit-details-marker]:hidden">
              <span aria-hidden="true" className="mono inline-block transition-transform group-open:rotate-90">›</span>
              Fewer false alarms, or fewer misses?
            </summary>
            <TuneLine tune={TUNE} lead={Number(TUNE_LEAD)} className="mb-2" />
          </details>
          <BidHeader />
          {worth.length === 0 && list.every((e) => e.leaving) ? (
            <EmptyState line="No alerts here." linkLabel="Clear filters" onClick={clear} />
          ) : (
            <div ref={listRef} style={{ minHeight: minH }}>
              {list.map(({ item: a, leaving, entering }) => (
                <div key={a.id} data-flip={a.id} className={`border-b border-line ${leaving ? "row-leaving" : entering ? "row-entering" : ""}`}>
                  <BidRow a={a} rank={ranks.get(a.id) ?? 0} hot={hovered === a.id} onHover={setHovered} onOpen={open} />
                </div>
              ))}
            </div>
          )}
          {losing.length > 0 && (
            <details className="group mt-8">
              <summary className="tap t-label flex h-11 cursor-pointer list-none items-center gap-2 border-b border-ink text-ink-2 hover:text-ink [&::-webkit-details-marker]:hidden">
                <span aria-hidden="true" className="mono inline-block transition-transform group-open:rotate-90">›</span>
                Not worth bidding · cost &gt; expected win · {losing.length}
              </summary>
              {losing.map((a) => (
                <div key={a.id} className="border-b border-line opacity-80">
                  <BidRow a={a} rank={ranks.get(a.id) ?? 0} hot={hovered === a.id} onHover={setHovered} onOpen={open} />
                </div>
              ))}
            </details>
          )}
          {noValue.length > 0 && (
            <div className="mt-8">
              <h3 className="t-label flex h-11 items-center border-b border-ink text-ink-2">No value published · not in the € total · {noValue.length}</h3>
              {noValue.map((a) => (
                <div key={a.id} className="border-b border-line">
                  <BidRow a={a} rank={ranks.get(a.id) ?? 0} hot={hovered === a.id} onHover={setHovered} onOpen={open} />
                </div>
              ))}
            </div>
          )}
        </section>
        <section aria-labelledby="stop-title" className="xl:col-span-3">
          <div className="flex h-9 items-center justify-between border-b border-stop">
            <h2 id="stop-title" className="t-label text-stop">⊘ Skip these · {stops.length}</h2>
            <button type="button" aria-expanded={why} aria-controls="stop-why" onClick={() => setWhy((v) => !v)} className="tap t-meta inline-flex h-9 items-center gap-1 text-stop underline underline-offset-4 hover:text-ink">
              Why? <span aria-hidden="true" className="mono">{why ? "−" : "+"}</span>
            </button>
          </div>
          {why && (
            <p id="stop-why" className="tip-in border-b border-[#F2C9C0] bg-stop-wash px-3 py-3 text-[14px] leading-snug">
              Every past award here that published a bid count drew a single bid. The next tender is likely shaped for the usual winner, so a new bidder rarely wins.
            </p>
          )}
          {stops.length === 0 ? (
            <p className="t-label py-8 text-ink-2">None for this filter.</p>
          ) : (
            <ul className="mt-3 flex flex-col">
              {stops.map((s) => <li key={s.id}><StopRow s={s} /></li>)}
            </ul>
          )}
        </section>
      </div>

      <AlertDrawer alert={openAlert} onClose={() => setOpenId(null)} returnTo={opener.current} />
    </>
  );
}
