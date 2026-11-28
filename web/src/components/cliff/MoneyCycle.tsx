"use client";
import { useMemo, useState } from "react";
import { REAL_EU_CYCLE, REAL_EU_PROFILE, type EuCycleQuarter, type EuEffect, type EuPp } from "@/data/real";
import { fmtDate } from "@/lib/real";
import { useWidth } from "@/lib/hooks";

const CY = REAL_EU_CYCLE;
const EF = CY.effects;
const PR = REAL_EU_PROFILE;
const NAMES: Record<string, string> = {
  AT: "Austria", BE: "Belgium", BG: "Bulgaria", CY: "Cyprus", CZ: "Czechia", DE: "Germany", DK: "Denmark", EE: "Estonia",
  EL: "Greece", ES: "Spain", FI: "Finland", FR: "France", HR: "Croatia", HU: "Hungary", IE: "Ireland", IT: "Italy",
  LT: "Lithuania", LU: "Luxembourg", LV: "Latvia", MT: "Malta", NL: "Netherlands", PL: "Poland", PT: "Portugal",
  RO: "Romania", SE: "Sweden", SI: "Slovenia", SK: "Slovakia",
};
const pct = (v: number, d = 0) => `${(v * 100).toFixed(d)}%`;
const x2 = (v: number) => `×${v.toFixed(2)}`;
const ci = (e: EuEffect) => `95% interval ${x2(e.lo)}–${x2(e.hi)}, ${e.n} countries`;
const pp = (e: EuPp) => `${e.pp > 0 ? "+" : e.pp < 0 ? "−" : ""}${Math.abs(e.pp).toFixed(1)} pp`;
const ppci = (e: EuPp) => `95% interval ${e.lo.toFixed(1)} to ${e.hi.toFixed(1)} pp`;
const qKey = (q: string) => { const [y, n] = q.split("-Q").map(Number); return y * 4 + n - 1; };
const qName = (k: number) => `${Math.floor(k / 4)}-Q${(k % 4) + 1}`;

/* Every quarter from the first to the last in the data; quarters without data (the 2023-Q4 format switch) stay empty. */
const K0 = qKey(CY.eu_total[0].q);
const K1 = qKey(CY.eu_total[CY.eu_total.length - 1].q);
const QUARTERS = Array.from({ length: K1 - K0 + 1 }, (_, i) => qName(K0 + i));
const GAP = "2023-Q4";
const PART = CY.partial_quarter;
const LAST_FULL = CY.eu_total.filter((r) => !r.partial).at(-1)!;
const PEAK = CY.eu_total.filter((r) => !r.partial && r.share !== null).reduce((a, b) => ((b.share ?? 0) > (a.share ?? 0) ? b : a));
const PART_ROW = CY.eu_total.find((r) => r.partial)!;
/** Position of a calendar date on the quarter axis (0 = start of the first quarter). */
const datePos = (iso: string) => {
  const d = new Date(iso + "T00:00:00Z");
  const k = d.getUTCFullYear() * 4 + Math.floor(d.getUTCMonth() / 3);
  const qs = Date.UTC(d.getUTCFullYear(), Math.floor(d.getUTCMonth() / 3) * 3, 1);
  const qe = Date.UTC(d.getUTCFullYear(), Math.floor(d.getUTCMonth() / 3) * 3 + 3, 1);
  return k - K0 + (d.getTime() - qs) / (qe - qs);
};
const MARKS = [
  { date: "2021-01-01", short: "2021-27 START", tone: "ink" as const },
  { date: "2023-12-31", short: "2014-20 ENDS", tone: "ink" as const },
  { date: "2026-08-31", short: "31 AUG TARGETS", tone: "ink" as const },
  { date: "2026-12-31", short: "31 DEC LAST PAYMENTS", tone: "stop" as const },
];

function CycleChart({ cc }: { cc: string | null }) {
  const { ref, w: mw } = useWidth<HTMLDivElement>(1200);
  const w = Math.max(320, mw);
  const H = 320, base = 262, top = 44, padL = 40, padR = 8;
  const country = cc ? CY.countries[cc] ?? [] : [];
  const at = (rows: EuCycleQuarter[], q: string) => rows.find((r) => r.q === q) ?? null;
  const peak = Math.max(...CY.eu_total.map((r) => r.share ?? 0), ...country.map((r) => r.share ?? 0));
  const max = Math.max(0.2, Math.ceil(peak * 20) / 20);
  const ticks = Array.from({ length: Math.round(max / 0.05) + 1 }, (_, i) => i * 0.05).filter((t, i, a) => a.length <= 6 || i % 2 === 0);
  const step = (w - padL - padR) / (QUARTERS.length + 1); // one extra slot so the 31 Dec marker fits
  const bw = Math.max(3, step * (cc ? 0.36 : 0.6));
  const xs = (i: number) => padL + i * step;
  const y = (v: number) => base - (Math.min(v, max) / max) * (base - top);
  const [hov, setHov] = useState<number | null>(null);
  const hq = hov !== null ? QUARTERS[hov] : null;
  const bar = (r: EuCycleQuarter | null, x: number, fill: string) => {
    if (!r || r.share === null) return null;
    return <rect x={x} y={y(r.share)} width={bw} height={base - y(r.share)} fill={r.partial ? "#fff" : fill} stroke={r.partial ? fill : "none"} strokeDasharray={r.partial ? "3 2" : undefined} />;
  };
  const gi = QUARTERS.indexOf(GAP);
  const label = cc ? `EU total and ${NAMES[cc] ?? cc}` : "EU total";
  return (
    <div ref={ref} className="relative w-full" onMouseLeave={() => setHov(null)}>
      <svg width={w} height={H} viewBox={`0 0 ${w} ${H}`} role="img"
        aria-label={`EU-funded share of all TED calls per quarter, ${QUARTERS[0]} to ${PART.q} (partial), ${label}. Peak ${pct(PEAK.share ?? 0, 1)} in ${PEAK.q}; ${pct(PART_ROW.share ?? 0, 1)} in ${PART.days} 2026.`}>
        <defs>
          <pattern id="cyc-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="6" height="6" fill="#F6F6F6" /><line x1="0" y1="0" x2="0" y2="6" stroke="#DADADA" strokeWidth="1.5" />
          </pattern>
        </defs>
        {gi >= 0 && <rect x={xs(gi)} y={top - 4} width={step} height={base - top + 4} fill="url(#cyc-hatch)" />}
        {ticks.map((t) => (
          <g key={t}>
            <line x1={padL} x2={w - padR} y1={y(t)} y2={y(t)} stroke={t === 0 ? "#0A0A0A" : "#E4E4E4"} strokeWidth={t === 0 ? 1.5 : 1} />
            <text x={padL - 8} y={y(t) + 4} textAnchor="end" fontFamily="var(--font-mono)" fontSize="11" fill="#3A3A3A">{Math.round(t * 100)}%</text>
          </g>
        ))}
        {hov !== null && <rect x={xs(hov)} y={top - 4} width={step} height={base - top + 4} fill="#0A0A0A" opacity={0.05} />}
        {QUARTERS.map((q, i) => {
          const cx = xs(i) + step / 2;
          return (
            <g key={q}>
              {cc ? (
                <>
                  {bar(at(CY.eu_total, q), cx - bw - 1, "#3A3A3A")}
                  {bar(at(country, q), cx + 1, "#0E8A57")}
                </>
              ) : bar(at(CY.eu_total, q), cx - bw / 2, "#3A3A3A")}
              {q.endsWith("Q1") && (
                <text x={xs(i) + 2} y={base + 20} fontFamily="var(--font-mono)" fontSize="11" letterSpacing="0.5" fill="#3A3A3A">{q.slice(0, 4)}</text>
              )}
            </g>
          );
        })}
        {MARKS.map((m, j) => {
          const x = padL + datePos(m.date) * step;
          const col = m.tone === "stop" ? "#D23A1E" : "#0A0A0A";
          const right = x > w - 200;
          return (
            <g key={m.date}>
              <line x1={x} x2={x} y1={top - 30 + (j % 2) * 14} y2={base} stroke={col} strokeWidth={m.tone === "stop" ? 2 : 1} strokeDasharray={m.tone === "stop" ? undefined : "2 3"} />
              <text x={right ? x - 6 : x + 6} y={top - 22 + (j % 2) * 14} textAnchor={right ? "end" : "start"} fontFamily="var(--font-mono)" fontSize="11" letterSpacing="1" fill={col}>{m.short}</text>
            </g>
          );
        })}
        {gi >= 0 && <text x={xs(gi) + step / 2} y={base - 6} textAnchor="start" fontFamily="var(--font-mono)" fontSize="9" fill="#3A3A3A" transform={`rotate(-90 ${xs(gi) + step / 2} ${base - 6})`}>FORMAT SWITCH</text>}
        {QUARTERS.map((_, i) => <rect key={`h${i}`} x={xs(i)} y={0} width={step} height={H - 20} fill="transparent" onMouseEnter={() => setHov(i)} />)}
      </svg>
      {hq && (
        <div className="tip-in pointer-events-none absolute z-10 -translate-x-1/2 border border-ink bg-paper px-3 py-2 whitespace-nowrap" style={{ left: Math.min(Math.max(xs(hov!) + step / 2, 150), w - 150), top: 48 }}>
          <p className="text-[13px] font-medium">{hq}{hq === PART.q ? ` · ${PART.days} only` : ""}</p>
          {hq === GAP ? <p className="mono mt-0.5 text-[12px] text-ink-2">Left out: legacy and eForms notices mix</p> : (
            [["EU total", at(CY.eu_total, hq), "text-ink"] as const, ...(cc ? [[NAMES[cc] ?? cc, at(country, hq), "text-flow"] as const] : [])].map(([n, r, cls]) => (
              <p key={n} className={`mono mt-0.5 text-[12px] ${cls}`}>{n}: {r?.share != null ? pct(r.share, 1) : "–"} EU-funded · {r ? `${r.eu.toLocaleString("en-GB")} of ${r.all.toLocaleString("en-GB")} calls` : "no data"}</p>
            ))
          )}
        </div>
      )}
    </div>
  );
}

function Effect({ e, tone, title, body }: { e: EuEffect; tone: "flow" | "stop" | "ink"; title: string; body: string }) {
  const cls = tone === "flow" ? "text-flow" : tone === "stop" ? "text-stop" : "text-ink";
  return (
    <div>
      <h3 className={`t-label ${cls}`}>{title}</h3>
      <p className={`t-fig mt-3 ${cls}`}>{x2(e.ratio)}</p>
      <p className="t-body mt-2 text-ink-2">{body}</p>
      <p className="t-meta mt-2 text-ink-2">{e.label} · {ci(e)}</p>
    </div>
  );
}

/** Real: EU-funded share of ALL TED calls 2019 → now, with the measured ramp and cliff (export_money.py). */
export function MoneyCycle() {
  const [cc, setCc] = useState<string>("");
  const codes = useMemo(() => Object.keys(CY.countries).sort((a, b) => (NAMES[a] ?? a).localeCompare(NAMES[b] ?? b)), []);
  const prev = PART.same_days_prior_year;
  const rampLo = Math.min(EF.ramp_2025_vs_2024.ratio, EF.ramp_cohesion_countries.ratio);
  const rampHi = Math.max(EF.ramp_2025_vs_2024.ratio, EF.ramp_cohesion_countries.ratio);
  return (
    <section aria-labelledby="money-cycle" className="border-t border-ink">
      <div className="page py-6 md:py-10">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 id="money-cycle" className="t-label text-ink">Real: the money cycle in every TED call, {QUARTERS[0].slice(0, 4)} → {fmtDate(CY.as_of)}</h2>
          <span className="t-meta inline-flex h-6 items-center gap-1.5 border border-flow px-2 text-flow"><span aria-hidden="true" className="inline-block size-1.5 rounded-full bg-flow-bright" />Real data · all TED calls, not a sample</span>
        </div>
        <p className="t-body mt-3 max-w-[90ch] text-ink-2">
          The cliff has started. The EU-funded share of calls peaked at <span className="text-ink">{pct(PEAK.share ?? 0, 1)}</span> in {PEAK.q}, fell to {pct(LAST_FULL.share ?? 0, 1)} in {LAST_FULL.q} and is <span className="text-stop">{pct(PART_ROW.share ?? 0, 1)}</span> so far in {PART.q} ({PART.days}), against {pct(prev.share, 1)} on the same days of {prev.q.slice(0, 4)}.
          New programmes ramp EU-funded calls about {x2(rampLo)}–{x2(rampHi)} within a year; the recovery-fund end has already cut them to {x2(EF.cliff_octnov_2026_vs_2025.ratio)} of last year&apos;s level.
        </p>

        <div className="mt-6 grid gap-6 border-t border-line pt-6 md:grid-cols-4">
          <Effect e={EF.ramp_cohesion_countries} tone="flow" title="Ramp: new programmes" body={`2021-27 cohesion programmes reached tendering: EU-funded calls grew ${x2(EF.ramp_cohesion_countries.ratio)} faster than other calls in the ${EF.ramp_cohesion_countries.n} cohesion-dominated countries (${x2(EF.ramp_2025_vs_2024.ratio)} EU-wide).`} />
          <Effect e={EF.cliff_octnov_2026_vs_2025} tone="stop" title="Cliff: recovery fund ends" body={`Since targets were due on 31 Aug, EU-funded calls run at ${x2(EF.cliff_octnov_2026_vs_2025.ratio)} of last year's level, relative to other calls.`} />
          <Effect e={EF.cliff_rrf_heavy} tone="stop" title="Cliff: recovery-fund-heavy" body={`In ${EF.cliff_rrf_heavy.codes?.join(", ")}, the drop began earlier: Q2–Q3 2026 at ${x2(EF.cliff_rrf_heavy.ratio)} of 2025.`} />
          <Effect e={EF.closure_2014_20} tone="ink" title="No cliff: 2014-20 closure" body="When the 2014-20 programmes ran out (eligibility ended 31 Dec 2023), calls did not fall off a cliff: their decline was slow, over several years." />
        </div>

        <div className="mt-8 mb-3 flex flex-wrap items-baseline justify-between gap-3">
          <h3 className="t-label text-ink-2">EU-funded share of all TED calls, per quarter</h3>
          <div className="t-meta flex flex-wrap items-center gap-4 text-ink-2">
            <span className="inline-flex items-center gap-1.5"><span className="inline-block h-3 w-2.5 bg-ink-2" />EU total</span>
            {cc && <span className="inline-flex items-center gap-1.5"><span className="inline-block h-3 w-2.5 bg-flow" />{NAMES[cc] ?? cc}</span>}
            <span className="inline-flex items-center gap-1.5"><span className="inline-block h-3 w-2.5 border border-dashed border-ink-2" />Partial quarter</span>
            <label className="t-label flex h-11 items-center gap-2 text-ink-2">Compare
              <select value={cc} onChange={(e) => setCc(e.target.value)} className="t-label h-8 border-b border-ink bg-transparent text-ink">
                <option value="">EU total only</option>
                {codes.map((k) => <option key={k} value={k}>{NAMES[k] ?? k}</option>)}
              </select>
            </label>
          </div>
        </div>
        <CycleChart cc={cc || null} />
        <p className="t-meta mt-4 max-w-[120ch] text-ink-2">
          Source: <a href={CY.source.url} target="_blank" rel="noopener noreferrer" className="text-ink underline underline-offset-4">TED CSV bulk files ↗</a> (field B_EU_FUNDS, to 2023-Q3) and the <a href="https://docs.ted.europa.eu/api/latest/index.html" target="_blank" rel="noopener noreferrer" className="text-ink underline underline-offset-4">TED search API ↗</a> (eForms eu-fund-lot, from 2024), 27 member states, data as of {fmtDate(CY.as_of)}.
          Effects compare EU-funded with other calls in the same quarters, so TED&apos;s overall growth and the seasons cancel out. {CY.quirks[0]} {CY.quirks[1]} The flag does not name the programme, so cohesion and recovery money are counted together.
        </p>
      </div>
    </section>
  );
}

function ProfileFact({ title, e, kind, note }: { title: string; e: EuPp; kind: "single" | "fail"; note: string }) {
  const good = kind === "single" ? e.pp < 0 : e.pp < 0;
  return (
    <div>
      <h3 className="t-label text-ink-2">{title}</h3>
      <p className={`t-fig mt-3 ${good ? "text-flow" : "text-stop"}`}>{pp(e)}</p>
      <p className="t-body mt-2 text-ink-2">{note}</p>
      <p className="t-meta mt-2 text-ink-2">Other lots: {pct(e.base)} · {ppci(e)} · {e.eu_lots.toLocaleString("en-GB")} EU-funded lots</p>
    </div>
  );
}

/** Real: how EU-funded tenders differ (single bids, failed procedures), TED award notices 2019-2023. */
export function TenderProfile() {
  const E = PR.effects;
  return (
    <section aria-labelledby="eu-profile" className="border-t border-ink">
      <div className="page py-6 md:py-8">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 id="eu-profile" className="t-label text-ink">Real: what an EU-funded tender looks like</h2>
          <span className="t-meta text-ink-2">TED award notices {PR.period} · compared with other lots in the same country, year, CPV division, contract type and procedure</span>
        </div>
        <div className="mt-6 grid gap-6 md:grid-cols-3">
          <ProfileFact title="EU-funded works · single bid" e={E.works.single_bid} kind="single" note="More bidders: fewer EU-funded works lots get only one offer." />
          <ProfileFact title="EU-funded works · procedure fails" e={E.works.fail} kind="fail" note="But they fail more often (unsuccessful or discontinued), so watch for a relaunch." />
          <ProfileFact title="EU-funded supplies · single bid" e={E.supplies.single_bid} kind="single" note="Fewer competitors: EU-funded supply lots more often get a single offer." />
        </div>
        <p className="t-meta mt-4 max-w-[120ch] text-ink-2">
          Source: <a href={PR.source.url} target="_blank" rel="noopener noreferrer" className="text-ink underline underline-offset-4">{PR.source.name} ↗</a>, fields B_EU_FUNDS, NUMBER_OFFERS, INFO_ON_NON_AWARD. {PR.caveats[0]} Services: {pp(E.services.single_bid)} single bid, {pp(E.services.fail)} fail. Funding secured does not mean a tender is safer.
        </p>
      </div>
    </section>
  );
}
