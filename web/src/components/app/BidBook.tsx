"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { ALERTS, STOPS, SIGNALS, type SignalKey, type Alert } from "@/data/sim";
import { PageHeader } from "./AppShell";
import { HorizonStrip } from "./HorizonStrip";
import { BidHeader, BidRow, StopRow } from "./Rows";
import { AlertDrawer } from "./AlertDrawer";
import { usePresence, useFlip } from "./useFlip";
import { SignalChip, FlowIcon } from "@/components/shared/Signal";
import { Legend, Term } from "@/components/shared/Term";
import { EmptyState, Odometer } from "@/components/shared/bits";
import { eur } from "@/lib/motion";

type Sort = "ev" | "lead" | "p";
const COUNTRIES = Array.from(new Set([...ALERTS, ...STOPS].map((a) => a.country))).sort();
const CATEGORIES = Array.from(new Set(ALERTS.map((a) => a.category))).sort();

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
  const [signal, setSignal] = useState<SignalKey | null>(null);
  const [country, setCountry] = useState("ALL");
  const [category, setCategory] = useState("ALL");
  const [sort, setSort] = useState<Sort>("ev");
  const [hovered, setHovered] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  // deep link: /app?alert=fr-n-0412 (buyer slug) or ?alert=a01 opens that alert's drawer
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("alert");
    if (!q) return;
    const hit = ALERTS.find((a) => a.id === q || a.slug === q.toLowerCase());
    if (hit) setOpenId(hit.id);
  }, []);
  const opener = useRef<HTMLElement | null>(null);

  const positives = useMemo(() => {
    const f = ALERTS.filter((a) => (!signal || a.signals.includes(signal)) && (country === "ALL" || a.country === country) && (category === "ALL" || a.category === category));
    const by: Record<Sort, (a: Alert, b: Alert) => number> = { ev: (a, b) => b.ev - a.ev, lead: (a, b) => a.lead - b.lead, p: (a, b) => b.pTender - a.pTender };
    return f.sort(by[sort]);
  }, [signal, country, category, sort]);
  const stops = useMemo(() => STOPS.filter((s) => (!signal || s.signals.includes(signal)) && (country === "ALL" || s.country === country)), [signal, country]);

  const list = usePresence(positives, (a) => a.id);
  const listRef = useRef<HTMLDivElement>(null);
  useFlip(listRef, list);
  // freeze the list height while rows leave / reorder, so the page doesn't jump
  const [minH, setMinH] = useState<number | undefined>(undefined);
  const lastH = useRef(0);
  useEffect(() => {
    const el = listRef.current;
    if (el) { setMinH(lastH.current || undefined); const t = setTimeout(() => { setMinH(undefined); lastH.current = el.offsetHeight; }, 440); return () => clearTimeout(t); }
  }, [positives]);
  useEffect(() => { if (listRef.current) lastH.current = listRef.current.offsetHeight; });
  // ranks are frozen for rows on their way out
  const rankMemo = useRef(new Map<string, number>());

  const total = positives.reduce((s, a) => s + a.ev, 0);
  const open = (id: string, el: Element) => { opener.current = el as HTMLElement; setOpenId(id); };
  const clear = () => { setSignal(null); setCountry("ALL"); setCategory("ALL"); };
  const openAlert = ALERTS.find((a) => a.id === openId) ?? null;
  const ranks = new Map(rankMemo.current);
  positives.forEach((a, i) => ranks.set(a.id, i + 1));
  rankMemo.current = ranks;

  return (
    <>
      <PageHeader
        kicker="For suppliers · Tenders before they are published, ranked by € you can expect to win"
        title="Bid book"
        right={
          <div className="flex items-end gap-6 md:gap-10">
            <div>
              <p className="t-meta text-ink-2"><Term k="EXPECTED €">You can expect to win</Term></p>
              <p className="t-fig mt-2"><Odometer value={eur(total)} /></p>
            </div>
            <div><p className="t-meta text-ink-2">Worth bidding</p><p className="t-fig mt-2 text-flow"><FlowIcon kind="bid" className="mr-2" /><Odometer value={String(positives.length)} /></p></div>
            <div><p className="t-meta text-ink-2">Don&apos;t bid</p><p className="t-fig mt-2 text-stop"><FlowIcon kind="stop" className="mr-2" /><Odometer value={String(stops.length)} /></p></div>
          </div>
        }
      />

      <section aria-label="Horizon" className="border-t border-ink">
        <div className="page py-4 md:py-6">
          <HorizonStrip alerts={positives} stops={stops} hovered={hovered} onHover={setHovered} onOpen={open} />
        </div>
      </section>

      <div className="border-t border-ink">
        <div className="page flex flex-col gap-3 py-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="lg:hidden"><Legend align="left" /></div>
          <div className="scroll-x -mx-4 flex gap-2 px-4 py-2 md:mx-0 md:px-0" role="group" aria-label="Filter by signal">
            <SignalChip label="All" active={!signal} onClick={() => setSignal(null)} />
            {SIGNALS.map((s) => <SignalChip key={s.key} k={s.key} label={s.label} active={signal === s.key} onClick={() => setSignal(signal === s.key ? null : s.key)} />)}
          </div>
          <div className="scroll-x -mx-4 flex items-center gap-6 px-4 md:mx-0 md:px-0">
            <Select label="Country" value={country} onChange={setCountry} options={[["ALL", "All"], ...COUNTRIES.map((c) => [c, c] as [string, string])]} />
            <Select label="Category" value={category} onChange={setCategory} options={[["ALL", "All"], ...CATEGORIES.map((c) => [c, c] as [string, string])]} />
            <Select label="Sort" value={sort} onChange={(v) => setSort(v as Sort)} options={[["ev", "Expected €"], ["lead", "Soonest"], ["p", "Chance"]]} />
          </div>
          <div className="max-lg:hidden"><Legend /></div>
        </div>
      </div>

      <div className="page grid gap-x-6 gap-y-10 border-t border-ink pt-4 pb-16 xl:grid-cols-12">
        <section aria-label="Ranked opportunities" className="xl:col-span-8">
          <BidHeader />
          {positives.length === 0 && list.every((e) => e.leaving) ? (
            <EmptyState line="No money moving here." linkLabel="Clear filters" onClick={clear} />
          ) : (
            <div ref={listRef} style={{ minHeight: minH }}>
              {list.map(({ item: a, leaving, entering }) => (
                <div key={a.id} data-flip={a.id} className={`border-b border-line ${leaving ? "row-leaving" : entering ? "row-entering" : ""}`}>
                  <BidRow a={a} rank={ranks.get(a.id) ?? 0} hot={hovered === a.id} onHover={setHovered} onOpen={open} />
                </div>
              ))}
            </div>
          )}
        </section>
        <section aria-labelledby="stop-title" className="xl:col-span-4">
          <div className="flex h-9 items-center justify-between border-b border-stop">
            <h2 id="stop-title" className="t-label text-stop">⊘ Stop bidding here · {stops.length}</h2>
            <span className="t-meta text-stop"><Term k="EXPECTED LOSS" align="right">Expected loss</Term></span>
          </div>
          {stops.length === 0 ? (
            <p className="t-label py-8 text-ink-2">No stop alerts.</p>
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
