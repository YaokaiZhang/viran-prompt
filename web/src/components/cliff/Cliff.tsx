"use client";
import { useEffect, useMemo, useState } from "react";
import { CLIFF_AGG, CLIFF_AUG, CLIFF_DEC, CLIFF_JUN, CLIFF_LAST_DATA, CLIFF_MONTHS, CLIFF_STOPS, COUNTRIES, type Country, type CountryStatus, type Stop } from "@/data/sim";
import { FACTS } from "@/data/facts";
import { PageHeader } from "@/components/app/AppShell";
import { SignalTags } from "@/components/shared/Signal";
import { eur } from "@/lib/motion";
import { EmptyState } from "@/components/shared/bits";
import { Legend } from "@/components/shared/Term";
import { useReducedMotion, useWidth } from "@/lib/hooks";

type Mode = "SURGE" | "CLIFF";
const YEAR = ["2025", "2026", "2026", "2026", "2026", "2026", "2026", "2026", "2026", "2026", "2026", "2026", "2026", "2027", "2027", "2027"];
const monthName = (i: number) => `${CLIFF_MONTHS[i]} ${YEAR[i]}`;
const times = (v: number) => `${v.toFixed(1)}× normal`;

/** Hero: monthly tender volume with a baseline that literally steps down at 31 Dec 2026. */
function CliffEdge({ mode }: { mode: Mode }) {
  const reduced = useReducedMotion();
  const { ref, w: mw } = useWidth<HTMLDivElement>(1200);
  const w = Math.max(320, mw);
  const H = 284, base = 250, maxH = 200, padL = 14, padR = 4;
  const [hov, setHov] = useState<number | null>(null);
  const step = (w - padL - padR) / 16;
  const bw = Math.max(6, step * 0.62);
  const x = (i: number) => padL + i * step + (step - bw) / 2;
  const edgeX = padL + (CLIFF_DEC + 1) * step;
  const augX = padL + (CLIFF_AUG + 1) * step;
  const [grown, setGrown] = useState(false);
  const [snapped, setSnapped] = useState(false);
  useEffect(() => {
    if (reduced) { setGrown(true); setSnapped(true); return; }
    const a = requestAnimationFrame(() => requestAnimationFrame(() => setGrown(true)));
    const t = setTimeout(() => setSnapped(true), 16 * 25 + 520);
    return () => { cancelAnimationFrame(a); clearTimeout(t); };
  }, [reduced]);
  const d = 0;
  return (
    <div ref={ref} className="relative w-full" onMouseLeave={() => setHov(null)}>
      <svg width={w} height={H} viewBox={`0 0 ${w} ${H}`} className={snapped && !reduced ? "jolt" : ""} role="img"
        aria-label="Bars rise until 31 August 2026 and fall to near zero after 31 December 2026; the baseline steps down at the deadline.">
        <rect x={edgeX} y={0} width={w - edgeX} height={base} fill={mode === "CLIFF" ? "#FBE9E5" : "transparent"} style={{ transition: "fill 240ms" }} />
        {CLIFF_AGG.map((v, i) => {
          const post = i > CLIFF_DEC;
          const forecast = i > CLIFF_LAST_DATA;
          const h = v * maxH;
          const b = post ? base + d : base;
          const dim = (mode === "SURGE" && post) || (mode === "CLIFF" && !post);
          const fill = post ? "url(#hatch-stop)" : forecast ? "#fff" : mode === "SURGE" && i >= CLIFF_JUN ? "#1DBF73" : "#C9C9C9";
          return (
            <rect key={i} x={x(i)} y={b - h} width={bw} height={h}
              fill={fill} stroke={post ? "#D23A1E" : forecast ? (mode === "CLIFF" ? "#8A8A8A" : "#0E8A57") : "none"} strokeDasharray={forecast ? "4 3" : undefined}
              opacity={dim && post ? 0.45 : 1}
              style={{ transformBox: "fill-box", transformOrigin: "bottom", transform: grown ? "scaleY(1)" : "scaleY(0)", transition: reduced ? "none" : `transform 420ms cubic-bezier(0.22,1,0.36,1) ${i * 25}ms, y 240ms cubic-bezier(0.65,0,0.35,1), fill 240ms` }} />
          );
        })}
        <path d={`M0 ${base} H${edgeX} V${base + d} H${w}`} fill="none" stroke="#0A0A0A" strokeWidth={1.5} style={{ transition: reduced ? "none" : "d 240ms cubic-bezier(0.65,0,0.35,1)" }} />
        <line x1={augX} x2={augX} y1={20} y2={base} stroke="#0A0A0A" strokeWidth={1} />
        <text x={augX - 6} y={30} textAnchor="end" fontFamily="var(--font-mono)" fontSize="11" letterSpacing="1.2" fill="#0A0A0A">31 AUG</text>
        <line x1={edgeX} x2={edgeX} y1={20} y2={base + d} stroke="#D23A1E" strokeWidth={2} />
        <text x={w - edgeX < 150 ? edgeX - 6 : edgeX + 6} y={w - edgeX < 150 ? 46 : 30} textAnchor={w - edgeX < 150 ? "end" : "start"} fontFamily="var(--font-mono)" fontSize="11" letterSpacing="1.2" fill="#D23A1E" stroke="#fff" strokeWidth={4} paintOrder="stroke">{w - edgeX < 150 ? "31 DEC" : "31 DEC · EU MONEY STOPS"}</text>
        {CLIFF_MONTHS.map((m, i) => (
          <text key={i} x={x(i) + bw / 2} y={base + 24} textAnchor="middle" fontFamily="var(--font-mono)" fontSize="11" letterSpacing="0.5" fill={hov === i ? "#0A0A0A" : "#3A3A3A"}>{w < 1000 && i % 2 !== 0 ? "" : (i === 0 || m === "JAN" ? `${m} ${YEAR[i]}` : m)}</text>
        ))}
        {CLIFF_AGG.map((_, i) => <rect key={`hit${i}`} x={padL + i * step} y={0} width={step} height={H - 24} fill="transparent" onMouseEnter={() => setHov(i)} />)}
      </svg>
      {hov !== null && (
        <div className="tip-in pointer-events-none absolute z-10 -translate-x-1/2 border border-ink bg-paper px-3 py-2 whitespace-nowrap" style={{ left: Math.min(Math.max(x(hov) + bw / 2, 90), w - 90), top: Math.max(0, base - CLIFF_AGG[hov] * maxH - 64) }}>
          <p className="text-[13px] font-medium">{monthName(hov)}</p>
          <p className={`mono mt-0.5 text-[12px] ${hov > CLIFF_DEC ? "text-stop" : "text-ink-2"}`}>{(CLIFF_AGG[hov] * 2).toFixed(1)}× normal volume{hov > CLIFF_LAST_DATA ? " · forecast" : ""}</p>
        </div>
      )}
    </div>
  );
}

const STATUS_CLS: Record<CountryStatus, string> = { "FAR BEHIND": "border-stop bg-stop text-paper", BEHIND: "border-stop text-stop", "ON TRACK": "border-ink text-ink", AHEAD: "border-mute text-ink-2" };

function CountryMultiple({ c, mode, hover, onHover }: { c: Country; mode: Mode; hover: number | null; onHover: (i: number | null) => void }) {
  const max = 1.25;
  const W = 160, Hc = 100, base = 86;
  const step = W / 16, bw = step * 0.62;
  return (
    <div className="border-t border-ink pt-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="t-h3 mono">{c.code}</h3>
        <span className={`t-meta inline-flex h-5 items-center border px-1.5 ${STATUS_CLS[c.status]}`} title={`${c.behindPct}% of its EU recovery money still unspent`}>{c.status.includes("BEHIND") ? "⊘ " : ""}{c.status} · {c.behindPct}% left</span>
      </div>
      <svg viewBox={`0 0 ${W} ${Hc}`} preserveAspectRatio="none" className="nss mt-3 h-[160px] w-full" role="img"
        aria-label={`${c.code}: ${c.status.toLowerCase()}, ${c.status.includes("BEHIND") ? "surges before the deadline then falls off" : c.status === "AHEAD" ? "spent early, flat across the deadline" : "gentle hump, soft landing after the deadline"} (simulated)`}
        onMouseLeave={() => onHover(null)}>
        {hover !== null && <rect x={hover * step} y={0} width={step} height={Hc} fill="#F5F5F3" />}
        {c.series.map((v, i) => {
          const post = i > CLIFF_DEC;
          const h = (Math.min(v, max) / max) * (base - 8);
          const b = base;
          const surge = c.status.includes("BEHIND") && i >= CLIFF_JUN && i <= CLIFF_LAST_DATA;
          const fill = post
            ? (mode === "CLIFF" ? "url(#hatch-stop)" : "#E4E4E4")
            : mode === "SURGE" && surge ? "#1DBF73" : "#C9C9C9";
          return <rect key={i} x={i * step + (step - bw) / 2} y={b - h} width={bw} height={h} fill={fill} />;
        })}
        <line x1={0} x2={W} y1={base} y2={base} stroke="#0A0A0A" strokeWidth={1} />
        <line x1={(CLIFF_AUG + 1) * step} x2={(CLIFF_AUG + 1) * step} y1={4} y2={base} stroke="#0A0A0A" strokeWidth={1} opacity={0.5} />
        <line x1={(CLIFF_DEC + 1) * step} x2={(CLIFF_DEC + 1) * step} y1={4} y2={base} stroke="#D23A1E" strokeWidth={1.5} />
        {c.series.map((_, i) => <rect key={`h${i}`} x={i * step} y={0} width={step} height={Hc} fill="transparent" onMouseEnter={() => onHover(i)} />)}
      </svg>
      <p className="t-meta mt-2 flex justify-between text-ink-2">
        {hover !== null
          ? <span className="text-ink">{monthName(hover)} · {times(c.series[hover] / 0.37)}</span>
          : <span>DEC 2025</span>}
        <span>{hover !== null ? "" : "MAR 2027"}</span>
      </p>
    </div>
  );
}

/** /cliff — the EU-money cliff (5.3). */
export function CliffView() {
  const [mode, setMode] = useState<Mode>("SURGE");
  const [sort, setSort] = useState<"code" | "behind" | "az">("code");
  const [status, setStatus] = useState<"ALL" | CountryStatus>("ALL");
  const [all, setAll] = useState(false);
  const [hover, setHover] = useState<number | null>(null);
  const list = useMemo(() => {
    const f = COUNTRIES.filter((c) => status === "ALL" || c.status === status);
    return [...f].sort(sort === "code" ? (a, b) => a.code.localeCompare(b.code) : sort === "behind" ? (a, b) => b.behindPct - a.behindPct : (a, b) => a.behindPct - b.behindPct);
  }, [sort, status]);
  const shown = all ? list : list.slice(0, 12);
  return (
    <>
      <PageHeader
        kicker={`Signal · EU recovery fund deadline · Targets ${FACTS.rrf.targetsDue} · Last payments ${FACTS.rrf.paymentsDue}`}
        title="EU money cliff"
        right={
          <div className="text-right">
            <p className="t-fig-xl text-stop">{FACTS.rrf.paymentsDueDots}</p>
            <p className="t-body mt-3 max-w-[44ch] text-ink-2 md:ml-auto">After this date the EU&apos;s post-COVID recovery money stops. Countries behind on spending rush to tender now, then go quiet.</p>
          </div>
        }
      />
      <section aria-label="Aggregate tender volume" className="border-t border-ink">
        <div className="page py-6 md:py-10">
          <div className="mb-4 flex items-baseline justify-between">
            <h2 className="t-label text-ink-2">Tenders per month, all 27 EU member states · 1.0× = a normal month</h2>
            <p className="t-meta flex items-center gap-4 text-ink-2"><span className="inline-flex items-center gap-1.5"><span className="inline-block h-3 w-2.5 border border-dashed border-mute" />Forecast</span><span className="inline-flex items-center gap-1.5"><span className="hatch-stop inline-block h-3 w-2.5 border border-stop" />After the deadline</span><span>Hover a bar</span></p>
          </div>
          <CliffEdge mode={mode} />
        </div>
      </section>
      <div className="border-t border-ink">
        <div className="page flex flex-wrap items-center justify-between gap-3 py-3">
          <div className="flex flex-wrap items-center gap-3" role="group" aria-label="Show">
            <span className="t-label text-ink-2">Show</span>
            <div className="flex">
              {(["SURGE", "CLIFF"] as Mode[]).map((m) => (
                <button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)} data-ink={mode === m ? "" : undefined}
                  className={`tap t-label inline-flex h-8 items-center gap-1.5 border px-3 transition-colors ${m === "CLIFF" ? "-ml-px" : ""} ${mode === m ? (m === "SURGE" ? "border-ink bg-ink text-paper" : "border-stop bg-stop text-paper") : "border-ink hover:bg-wash"}`}>
                  {m === "SURGE" ? "Before: the rush" : "⊘ After: the drop"}
                </button>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-6">
            <Legend terms={["EU RECOVERY FUND"]} />
            <label className="t-label flex h-11 items-center gap-2 text-ink-2">Status
              <select value={status} onChange={(e) => setStatus(e.target.value as typeof status)} className="t-label h-8 border-b border-ink bg-transparent text-ink">
                <option value="ALL">All</option><option value="FAR BEHIND">Far behind</option><option value="BEHIND">Behind</option><option value="ON TRACK">On track</option><option value="AHEAD">Ahead</option>
              </select>
            </label>
            <label className="t-label flex h-11 items-center gap-2 text-ink-2">Sort
              <select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} className="t-label h-8 border-b border-ink bg-transparent text-ink">
                <option value="code">Code</option><option value="behind">Most behind</option><option value="az">Least behind</option>
              </select>
            </label>
          </div>
        </div>
      </div>
      <section aria-label="Countries" className="border-t border-ink">
        <div className="page pt-6 pb-10">
          <p className="t-meta mb-6 flex flex-wrap items-center gap-x-6 gap-y-2 text-ink-2">
            {mode === "SURGE"
              ? <span className="inline-flex items-center gap-1.5"><span className="inline-block h-3 w-2.5 bg-flow-bright" />Rush months (Jun–Nov 2026)</span>
              : <span className="inline-flex items-center gap-1.5"><span className="hatch-stop inline-block h-3 w-2.5" />After 31 Dec: EU money gone</span>}
            <span className="inline-flex items-center gap-1.5"><span className="inline-block h-3 w-2.5 bg-ghost" />Other months</span>
            <span>Badge = how much of its EU money the country still has to spend</span>
            <span className="text-ink">Simulated: countries are anonymised until real spending data is loaded</span>
          </p>
          {shown.length === 0 ? (
            <EmptyState line="No country matches." linkLabel="Show all" onClick={() => setStatus("ALL")} />
          ) : (
            <div className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 md:gap-x-6 xl:grid-cols-4">
              {shown.map((c) => <CountryMultiple key={c.code} c={c} mode={mode} hover={hover} onHover={setHover} />)}
            </div>
          )}
          {list.length > 12 && (
            <button type="button" onClick={() => setAll((v) => !v)} className="tap t-label mt-8 underline underline-offset-4">
              {all ? "Show 12" : `Show all ${COUNTRIES.length} member states`}
            </button>
          )}
        </div>
      </section>
      {mode === "CLIFF" && (
        <section aria-labelledby="cliff-stops" className="border-t border-stop">
          <div className="page pt-6 pb-16">
            <h2 id="cliff-stops" className="t-label mb-4 text-stop">⊘ Stop bidding: buyers whose EU money is all spent</h2>
            <ul className="grid gap-0 md:grid-cols-2 xl:grid-cols-3">
              {CLIFF_STOPS.map((s) => <li key={s.id}><StopRow s={s} /></li>)}
            </ul>
          </div>
        </section>
      )}
    </>
  );
}

/** Simulated stop row (this page is an illustration; its buyers have no page). */
function StopRow({ s }: { s: Stop }) {
  return (
    <div className="relative grid grid-cols-[18px_minmax(0,1fr)_auto] items-start gap-x-3 gap-y-2 border-b border-[#F2C9C0] bg-stop-wash py-3 pr-3 pl-5">
      <span aria-hidden="true" className="hatch-stop absolute inset-y-0 left-0 w-[3px]" />
      <span className="mono text-[13px] text-stop" aria-hidden="true">⊘</span>
      <span className="min-w-0">
        <span className="t-body block truncate font-medium">{s.buyer}</span>
        <span className="t-body block truncate text-ink-2">{s.category}</span>
      </span>
      <span className="t-fig-sm pt-0.5 text-right text-stop" title="Expected loss if you bid">{eur(s.ev)}</span>
      <span className="col-span-2 col-start-2 flex flex-wrap items-center gap-3">
        <SignalTags ks={s.signals} tone="stop" />
        <span className="t-meta text-stop">{s.reason}</span>
      </span>
    </div>
  );
}
