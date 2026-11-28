"use client";
import { useMemo, useState } from "react";
import { REAL_CLIFF, REAL_RRF, type RrfCountry, type RrfGroupMonth } from "@/data/real";
import { FACTS } from "@/data/facts";
import { PageHeader } from "@/components/app/AppShell";
import { fmtDate } from "@/lib/real";
import { useWidth } from "@/lib/hooks";
import { Legend } from "@/components/shared/Term";
import { MoneyCycle, TenderProfile } from "./MoneyCycle";
import { GrantTender } from "./GrantTender";
import { REAL_EU_CYCLE } from "@/data/real";

const CLIFF_NOW = REAL_EU_CYCLE.effects.cliff_octnov_2026_vs_2025;

const RRF = REAL_RRF;
const LINK = RRF.ted_link;
const EU_SHARE = RRF.eu.disbursed_share;
const MON = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const MON_LC = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const FEW_CALLS = 100;

const bn = (v: number) => `€${(v / 1e9).toFixed(1)}bn`;
const money = (v: number) => (v >= 1e9 ? bn(v) : `€${Math.round(v / 1e6).toLocaleString("en-GB")}M`);
const pct = (v: number, d = 0) => `${(v * 100).toFixed(d)}%`;
const monthLabel = (ym: string) => { const [y, m] = ym.split("-").map(Number); return `${MON_LC[m - 1]} ${y}`; };
const addMonth = (ym: string, n: number) => { const [y, m] = ym.split("-").map(Number); const k = y * 12 + m - 1 + n; return `${Math.floor(k / 12)}-${String((k % 12) + 1).padStart(2, "0")}`; };

/* Months shown in the hero: the TED data months, then through Mar 2027 (after the deadline, nothing to measure yet). */
const DATA_MONTHS = REAL_CLIFF.months;
const LAST_DATA = DATA_MONTHS[DATA_MONTHS.length - 1];
const SLOTS = Array.from({ length: 16 }, (_, i) => addMonth(DATA_MONTHS[0], i));
const IDX_AUG = SLOTS.indexOf("2026-08");
const IDX_DEC = SLOTS.indexOf("2026-12");
const groupAt = (g: RrfGroupMonth[], m: string) => g.find((x) => x.month === m) ?? null;

/** Laggard figures quoted in the text, read from the data (not typed in). */
const BEHIND_JUN = groupAt(LINK.behind_monthly, "2026-06");
const BEHIND_OCT = groupAt(LINK.behind_monthly, "2026-10");
const BEHIND_FULL = LINK.behind_monthly.filter((m) => m.month !== LAST_DATA && m.calls >= FEW_CALLS && m.eu_share !== null);
const BEHIND_PEAK = BEHIND_FULL.reduce((a, b) => ((b.eu_share ?? 0) > (a.eu_share ?? 0) ? b : a), BEHIND_FULL[0]);
const R_TEXT = LINK.r === null ? "n/a" : LINK.r.toFixed(2).replace("-", "−");

/** Hero: EU-funded share of our TED calls per month, countries behind vs the rest, with the real deadline. */
/** Below the EU-wide paid share at the 1-decimal % shown on the page (avoids 80.0% vs 80.0% being 'below'). */
const isBehind = (share: number) => Math.round(share * 1000) < Math.round(EU_SHARE * 1000);

function ShareByMonth() {
  const { ref, w: mw } = useWidth<HTMLDivElement>(1200);
  const w = Math.max(320, mw);
  const H = 300, base = 252, top = 34, padL = 40, padR = 4;
  const max = 0.35;
  const step = (w - padL - padR) / SLOTS.length;
  const bw = Math.max(4, step * 0.3);
  const xs = (i: number) => padL + i * step;
  const y = (v: number) => base - (Math.min(v, max) / max) * (base - top);
  const edgeX = xs(IDX_DEC + 1);
  const augX = xs(IDX_AUG + 1);
  const [hov, setHov] = useState<number | null>(null);
  const hm = hov !== null ? SLOTS[hov] : null;
  const hb = hm ? groupAt(LINK.behind_monthly, hm) : null;
  const hr = hm ? groupAt(LINK.rest_monthly, hm) : null;
  const bar = (g: RrfGroupMonth | null, x: number, tone: "stop" | "ink", m: string) => {
    if (!g || g.eu_share === null) return null;
    const faded = g.calls < FEW_CALLS;
    const partial = m === LAST_DATA;
    const fill = tone === "stop" ? "#D23A1E" : "#3A3A3A";
    return <rect x={x} y={y(g.eu_share)} width={bw} height={base - y(g.eu_share)} fill={partial ? "#fff" : fill} stroke={partial ? fill : "none"} strokeDasharray={partial ? "3 2" : undefined} opacity={faded ? 0.35 : 1} />;
  };
  return (
    <div ref={ref} className="relative w-full" onMouseLeave={() => setHov(null)}>
      <svg width={w} height={H} viewBox={`0 0 ${w} ${H}`} role="img"
        aria-label={`EU-funded share of TED calls per month, ${monthLabel(DATA_MONTHS[0])} to ${monthLabel(LAST_DATA)}: countries behind on recovery payments versus the rest. No rise before the 31 December 2026 deadline; months after it cannot be measured yet.`}>
        <rect x={edgeX} y={top - 14} width={w - edgeX} height={base - top + 14} fill="url(#hatch-wash)" />
        <defs>
          <pattern id="hatch-wash" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="6" height="6" fill="#FBF4F2" /><line x1="0" y1="0" x2="0" y2="6" stroke="#F2C9C0" strokeWidth="1.5" />
          </pattern>
        </defs>
        {[0, 0.1, 0.2, 0.3].map((t) => (
          <g key={t}>
            <line x1={padL} x2={w - padR} y1={y(t)} y2={y(t)} stroke={t === 0 ? "#0A0A0A" : "#E4E4E4"} strokeWidth={t === 0 ? 1.5 : 1} />
            <text x={padL - 8} y={y(t) + 4} textAnchor="end" fontFamily="var(--font-mono)" fontSize="11" fill="#3A3A3A">{Math.round(t * 100)}%</text>
          </g>
        ))}
        {hov !== null && <rect x={xs(hov)} y={top - 14} width={step} height={base - top + 14} fill="#0A0A0A" opacity={0.04} />}
        {SLOTS.map((m, i) => {
          const cx = xs(i) + step / 2;
          return (
            <g key={m}>
              {bar(groupAt(LINK.behind_monthly, m), cx - bw - 1, "stop", m)}
              {bar(groupAt(LINK.rest_monthly, m), cx + 1, "ink", m)}
              <text x={cx} y={base + 22} textAnchor="middle" fontFamily="var(--font-mono)" fontSize="11" letterSpacing="0.5" fill={hov === i ? "#0A0A0A" : "#3A3A3A"}>
                {w < 900 && i % 2 !== 0 ? "" : (i === 0 || m.endsWith("-01") ? `${MON[Number(m.slice(5)) - 1]} ${m.slice(0, 4)}` : MON[Number(m.slice(5)) - 1])}
              </text>
            </g>
          );
        })}
        <line x1={augX} x2={augX} y1={top - 14} y2={base} stroke="#0A0A0A" strokeWidth={1} />
        <text x={augX - 6} y={top - 2} textAnchor="end" fontFamily="var(--font-mono)" fontSize="11" letterSpacing="1.2" fill="#0A0A0A">31 AUG · TARGETS DUE</text>
        <line x1={edgeX} x2={edgeX} y1={top - 14} y2={base} stroke="#D23A1E" strokeWidth={2} />
        <text x={edgeX + 8} y={top - 2} fontFamily="var(--font-mono)" fontSize="11" letterSpacing="1.2" fill="#D23A1E">31 DEC · LAST PAYMENTS</text>
        <text x={edgeX + 8} y={top + 16} fontFamily="var(--font-mono)" fontSize="11" letterSpacing="0.6" fill="#3A3A3A">NOT MEASURABLE</text>
        <text x={edgeX + 8} y={top + 31} fontFamily="var(--font-mono)" fontSize="11" letterSpacing="0.6" fill="#3A3A3A">UNTIL 2027</text>
        {SLOTS.map((_, i) => <rect key={`hit${i}`} x={xs(i)} y={0} width={step} height={H - 20} fill="transparent" onMouseEnter={() => setHov(i)} />)}
      </svg>
      {hov !== null && hm && (
        <div className="tip-in pointer-events-none absolute z-10 -translate-x-1/2 border border-ink bg-paper px-3 py-2 whitespace-nowrap" style={{ left: Math.min(Math.max(xs(hov) + step / 2, 130), w - 130), top: 40 }}>
          <p className="text-[13px] font-medium">{monthLabel(hm)}{hm === LAST_DATA ? " · partial month" : ""}</p>
          {hb || hr ? (
            <>
              <p className="mono mt-0.5 text-[12px] text-stop">Behind: {hb?.eu_share != null ? pct(hb.eu_share) : "–"} EU-funded · {hb?.eu_funded ?? 0} of {hb?.calls ?? 0} calls</p>
              <p className="mono mt-0.5 text-[12px] text-ink-2">Rest: {hr?.eu_share != null ? pct(hr.eu_share) : "–"} EU-funded · {hr?.eu_funded ?? 0} of {hr?.calls ?? 0} calls</p>
            </>
          ) : <p className="mono mt-0.5 text-[12px] text-ink-2">No data yet</p>}
        </div>
      )}
    </div>
  );
}

/** 0–100% bar with a tick at the EU-wide paid share. */
function Meter({ v, tone, label }: { v: number; tone: "stop" | "ink" | "mute"; label: string }) {
  const fill = tone === "stop" ? "bg-stop" : tone === "ink" ? "bg-ink" : "bg-ink-2";
  return (
    <span className="relative block h-2 w-full bg-line" role="img" aria-label={label}>
      <span className={`absolute inset-y-0 left-0 ${fill}`} style={{ width: `${Math.max(v * 100, v > 0 ? 0.6 : 0)}%` }} />
      <span aria-hidden="true" className="absolute -top-1 -bottom-1 w-px bg-ink" style={{ left: `${EU_SHARE * 100}%` }} />
    </span>
  );
}

function badge(c: RrfCountry): { text: string; cls: string } {
  if (c.disbursed_share >= 1) return { text: "Paid in full", cls: "border-mute text-ink-2" };
  if (c.milestones_fulfilled === 0 && c.disbursed_eur > 0) return { text: "⊘ Pre-financing only", cls: "border-stop bg-stop text-paper" };
  if (isBehind(c.disbursed_share)) return { text: "⊘ Below EU-wide share", cls: "border-stop text-stop" };
  return { text: "At or above EU-wide share", cls: "border-ink text-ink" };
}

const COLS = "grid grid-cols-[28px_minmax(150px,1.1fr)_minmax(180px,1.3fr)_minmax(160px,1.1fr)_minmax(110px,0.7fr)_minmax(100px,0.6fr)_minmax(120px,0.7fr)] items-center gap-x-5";

function CountryRow({ c, n }: { c: RrfCountry; n: number }) {
  const b = badge(c);
  const behind = isBehind(c.disbursed_share);
  return (
    <li className={`${COLS} border-b border-line py-3`}>
      <span className="t-meta text-ink-2">{String(n).padStart(2, "0")}</span>
      <span className="min-w-0">
        <span className="flex items-baseline gap-2"><span className="t-fig-sm">{c.code}</span><span className="t-body truncate">{c.name}</span></span>
        <span className={`t-meta mt-1.5 inline-flex h-5 items-center border px-1.5 ${b.cls}`}>{b.text}</span>
      </span>
      <span className="min-w-0">
        <span className="flex items-baseline justify-between gap-2">
          <span className={`t-fig-sm ${behind ? "text-stop" : ""}`}>{pct(c.disbursed_share, 1)}</span>
          <span className="t-meta text-ink-2">{money(c.disbursed_eur)} / {money(c.allocation_eur)}</span>
        </span>
        <span className="mt-1.5 block"><Meter v={c.disbursed_share} tone={behind ? "stop" : "ink"} label={`${c.name}: ${pct(c.disbursed_share, 1)} of its recovery money paid`} /></span>
      </span>
      <span className="min-w-0">
        <span className="flex items-baseline justify-between gap-2">
          <span className="t-fig-sm">{pct(c.fulfilled_share)}</span>
          <span className="t-meta text-ink-2">{c.milestones_fulfilled} / {c.milestones_total}</span>
        </span>
        <span className="mt-1.5 block"><Meter v={c.fulfilled_share} tone="mute" label={`${c.name}: ${c.milestones_fulfilled} of ${c.milestones_total} milestones and targets fulfilled`} /></span>
      </span>
      <span className="t-meta text-ink-2">{c.pending_requests ? <><span className="text-ink">{c.pending_requests}</span> · {money(c.pending_requested_eur)}</> : "None"}</span>
      <span className="t-meta text-ink-2">{c.last_payment_date ? fmtDate(c.last_payment_date) : "–"}</span>
      <span className="t-meta text-ink-2">{c.ted_calls ? <><span className="text-ink">{c.ted_calls}</span> · {pct(c.ted_eu_share ?? 0)} EU</> : "Not in sample"}</span>
    </li>
  );
}

type Sort = "behind" | "milestones" | "unpaid" | "az";
const SORTS: Record<Sort, [string, (a: RrfCountry, b: RrfCountry) => number]> = {
  behind: ["Furthest behind (paid)", (a, b) => a.disbursed_share - b.disbursed_share || a.fulfilled_share - b.fulfilled_share],
  milestones: ["Fewest milestones met", (a, b) => a.fulfilled_share - b.fulfilled_share || a.disbursed_share - b.disbursed_share],
  unpaid: ["Most money unpaid", (a, b) => (b.allocation_eur - b.disbursed_eur) - (a.allocation_eur - a.disbursed_eur)],
  az: ["Country A–Z", (a, b) => a.name.localeCompare(b.name)],
};

/** /cliff — the EU-money deadline, with the Commission's real payment figures (5.3). */
export function CliffView() {
  const [sort, setSort] = useState<Sort>("behind");
  const list = useMemo(() => [...RRF.countries].sort(SORTS[sort][1]), [sort]);
  const full = RRF.countries.filter((c) => c.disbursed_share >= 1).map((c) => c.code);
  const last = RRF.countries[0];
  const nextBehind = RRF.countries.slice(1, 4);
  return (
    <>
      <PageHeader
        kicker={`Signal · EU recovery fund deadline · Targets ${FACTS.rrf.targetsDue} · Last payments ${FACTS.rrf.paymentsDue}`}
        title="EU money cliff"
        right={
          <div className="text-right">
            <p className="t-fig-xl text-stop">{FACTS.rrf.paymentsDueDots}</p>
            <p className="t-body mt-3 max-w-[46ch] text-ink-2 md:ml-auto">After this date the Commission can no longer pay out recovery money. {bn(RRF.eu.unpaid_eur)} of the {bn(RRF.eu.allocation_eur)} is still unpaid.</p>
          </div>
        }
      />

      <section aria-label="EU totals" className="border-t border-ink">
        <div className="page grid grid-cols-2 gap-x-6 gap-y-6 py-6 md:grid-cols-4 md:py-8">
          <div>
            <p className="t-label text-ink-2">Paid out, EU-wide</p>
            <p className="t-fig mt-3">{pct(EU_SHARE, 1)}</p>
            <p className="t-meta mt-2 text-ink-2">{bn(RRF.eu.disbursed_eur)} of {bn(RRF.eu.allocation_eur)}</p>
          </div>
          <div>
            <p className="t-label text-ink-2">Milestones met</p>
            <p className="t-fig mt-3">{pct(RRF.eu.fulfilled_share)}</p>
            <p className="t-meta mt-2 text-ink-2">{RRF.eu.milestones_fulfilled.toLocaleString("en-GB")} of {RRF.eu.milestones_total.toLocaleString("en-GB")}</p>
          </div>
          <div>
            <p className="t-label text-ink-2">Furthest behind</p>
            <p className="t-fig mt-3 text-stop">{last.code} {pct(last.disbursed_share)}</p>
            <p className="t-meta mt-2 text-ink-2">Then {nextBehind.map((c) => `${c.code} ${pct(c.disbursed_share, 1)}`).join(" · ")}</p>
          </div>
          <div>
            <p className="t-label text-ink-2">Paid in full</p>
            <p className="t-fig mt-3">{full.length}</p>
            <p className="t-meta mt-2 text-ink-2">{full.join(" · ")}</p>
          </div>
        </div>
        <div className="page pb-6">
          <p className="t-meta flex flex-wrap items-center gap-x-4 gap-y-2 text-ink-2">
            <span className="inline-flex h-6 items-center gap-1.5 border border-flow px-2 text-flow"><span aria-hidden="true" className="inline-block size-1.5 rounded-full bg-flow-bright" />Real data</span>
            <span>Source: <a href={RRF.source.url} target="_blank" rel="noopener noreferrer" className="text-ink underline underline-offset-4">{RRF.source.name} ↗</a></span>
            <span>Data as of {fmtDate(RRF.as_of)}</span>
            <span>Paid = net payments incl. pre-financing · Milestones = milestones and targets fulfilled</span>
          </p>
        </div>
      </section>

      <MoneyCycle />

      <section aria-labelledby="cliff-honest" className="border-t border-ink">
        <div className="page grid gap-6 py-6 md:grid-cols-3 md:py-8">
          <div>
            <h2 id="cliff-honest" className="t-label text-ink">Real: the deadline</h2>
            <p className="t-body mt-2 text-ink-2">Targets were due {FACTS.rrf.targetsDue}. The last payments must be made by {FACTS.rrf.paymentsDue}. After that, unpaid recovery money is gone.</p>
          </div>
          <div>
            <h2 className="t-label text-ink">Real: the payment gaps</h2>
            <p className="t-body mt-2 text-ink-2">{RRF.countries.filter((c) => isBehind(c.disbursed_share)).length} of 27 countries are below the EU-wide {pct(EU_SHARE, 1)} paid. {last.name} has had only pre-financing ({last.milestones_fulfilled} of {last.milestones_total} milestones met).</p>
          </div>
          <div>
            <h2 className="t-label text-stop">Real: the drop has started, the rush has not</h2>
            <p className="t-body mt-2 text-ink-2">
              Across all TED calls, EU-funded calls in {REAL_EU_CYCLE.partial_quarter.days} run at ×{CLIFF_NOW.ratio.toFixed(2)} of last year&apos;s level (above). No last-minute rush showed up first.
              In our ~3% dataset sample, being behind does not go with more EU-funded calls (r = {R_TEXT}, {LINK.countries} countries with {LINK.min_calls}+ calls).
              {BEHIND_JUN?.eu_share != null && BEHIND_OCT?.eu_share != null && <> Pooled, countries behind run a higher EU-funded share all year (a few large senders such as RO and PL), but it is not climbing: {pct(BEHIND_JUN.eu_share)} in June, {pct(BEHIND_OCT.eu_share)} in October.</>}
            </p>
          </div>
        </div>
      </section>

      <section aria-label="EU-funded share of calls per month" className="border-t border-ink">
        <div className="page py-6 md:py-10">
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-3">
            <h2 className="t-label text-ink-2">Dataset sample (~3% of calls, since {monthLabel(DATA_MONTHS[0])}): share flagged EU-funded, per month, by recovery-payment status</h2>
            <p className="t-meta flex flex-wrap items-center gap-4 text-ink-2">
              <span className="inline-flex items-center gap-1.5"><span className="inline-block h-3 w-2.5 bg-stop" />{LINK.behind_codes.length} countries below EU-wide paid share</span>
              <span className="inline-flex items-center gap-1.5"><span className="inline-block h-3 w-2.5 bg-ink-2" />The other {27 - LINK.behind_codes.length}</span>
              <span className="inline-flex items-center gap-1.5"><span className="inline-block h-3 w-2.5 bg-ink-2 opacity-35" />Under {FEW_CALLS} calls</span>
              <span className="inline-flex items-center gap-1.5"><span className="inline-block h-3 w-2.5 border border-dashed border-ink-2" />Partial month</span>
              <span>Hover a month</span>
            </p>
          </div>
          <ShareByMonth />
          <p className="t-meta mt-4 max-w-[110ch] text-ink-2">
            In this ~3% sample the monthly share is too noisy to show the drop that the full TED series above shows. {BEHIND_PEAK?.eu_share != null && <>Highest full month for countries behind: {monthLabel(BEHIND_PEAK.month)}, {pct(BEHIND_PEAK.eu_share)}. </>}
            The eForms flag says a contract is EU-financed but does not name the programme, so recovery-fund calls cannot be isolated.
            Source: the provided dataset joined to TED, a ~3% sample of these buyers&apos; calls; the full-TED quarterly series above supersedes it for the overall trend.
          </p>
        </div>
      </section>

      <TenderProfile />

      <GrantTender />

      <div className="border-t border-ink">
        <div className="page flex flex-wrap items-center justify-between gap-3 py-3">
          <h2 className="t-label text-ink-2">All 27 member states · line on each bar = EU-wide {pct(EU_SHARE, 1)}</h2>
          <div className="flex flex-wrap items-center gap-6">
            <Legend terms={["EU RECOVERY FUND"]} />
            <label className="t-label flex h-11 items-center gap-2 text-ink-2">Sort
              <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="t-label h-8 border-b border-ink bg-transparent text-ink">
                {(Object.keys(SORTS) as Sort[]).map((k) => <option key={k} value={k}>{SORTS[k][0]}</option>)}
              </select>
            </label>
          </div>
        </div>
      </div>
      <section aria-label="Countries" className="border-t border-ink">
        <div className="page overflow-x-auto pt-4 pb-16">
          <div className="min-w-[1000px]">
            <div className={`${COLS} border-b border-ink pb-2`}>
              <span className="t-meta text-ink-2">#</span>
              <span className="t-meta text-ink-2">Country</span>
              <span className="t-meta text-ink-2">Paid out</span>
              <span className="t-meta text-ink-2">Milestones met</span>
              <span className="t-meta text-ink-2">Requests pending</span>
              <span className="t-meta text-ink-2">Last payment</span>
              <span className="t-meta text-ink-2">Our TED calls</span>
            </div>
            <ol>{list.map((c, i) => <CountryRow key={c.code} c={c} n={i + 1} />)}</ol>
            <p className="t-meta mt-4 text-ink-2">Our TED calls = calls for tenders in this dataset since {monthLabel(DATA_MONTHS[0])} · share flagged EU-funded. A sample, not every call.</p>
          </div>
        </div>
      </section>
    </>
  );
}
