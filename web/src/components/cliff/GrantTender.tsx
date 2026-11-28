"use client";
import { useState } from "react";
import { REAL_GRANTS, bzpNoticeUrl, type GrantExample } from "@/data/real/grants";
import { fmtDate } from "@/lib/real";
import { useWidth } from "@/lib/hooks";

const G = REAL_GRANTS;
const H = G.headline;
const pct = (v: number) => `${Math.round(v * 100)}%`;
const [LO, HI] = H.lag_iqr;
/** Event window shown in the chart: a year before the award to two years after. */
const PTS = G.curve.filter((p) => p.k >= -12 && p.k <= 24);

/** Three worked cases, with a short English name for each project (the grant list gives it in Polish). */
const PICKS: { gmina: string; short: string }[] = [
  { gmina: "Promna", short: "Road in the village of Pnie" },
  { gmina: "Strzyżewice", short: "Sports hall for the school in Żabia Wola" },
  { gmina: "Zagrodno", short: "Sewage plant in Modlikowice" },
];
const CASES = PICKS.map((p) => ({ ...p, e: G.examples.find((e) => e.gmina === p.gmina) })).filter(
  (c): c is { gmina: string; short: string; e: GrantExample } => !!c.e,
);

/** Share of grant projects with a matching BZP notice in month k after the award: same gmina vs neighbouring gmina (curve is per 1,000, shown in %). */
function EventChart() {
  const { ref, w: mw } = useWidth<HTMLDivElement>(1000);
  const w = Math.max(320, mw);
  const Hh = 440, base = 388, top = 40, padL = 48, padR = 8;
  const share = (v: number) => v / 10; // per 1,000 -> %
  const peak = Math.max(...PTS.map((p) => share(p.real)));
  const max = Math.ceil(peak / 5) * 5;
  const ticks = Array.from({ length: max / 5 + 1 }, (_, i) => i * 5);
  const step = (w - padL - padR) / PTS.length;
  const bw = Math.max(3, step * 0.5);
  const pw = Math.max(2, step * 0.2);
  const xs = (i: number) => padL + i * step;
  const cx = (i: number) => xs(i) + step / 2;
  const y = (v: number) => base - (Math.min(v, max) / max) * (base - top);
  const i0 = PTS.findIndex((p) => p.k === 0);
  const iLo = PTS.findIndex((p) => p.k === LO), iHi = PTS.findIndex((p) => p.k === HI);
  const iPk = PTS.findIndex((p) => share(p.real) === peak);
  const iPl = PTS.findIndex((p) => p.k === 11);
  const gx = (i: number) => cx(i) - bw / 2 + bw + 1; // placebo bar sits right beside the green bar
  const lblY = y(share(PTS[iPl].real) + 2.2);
  const [hov, setHov] = useState<number | null>(null);
  const hp = hov !== null ? PTS[hov] : null;
  const shift = (bw + pw + 1) / 2; // centre the bar pair on the month
  return (
    <div ref={ref} className="relative w-full" onMouseLeave={() => setHov(null)}>
      <svg width={w} height={Hh} viewBox={`0 0 ${w} ${Hh}`} role="img"
        aria-label={`Share of grant projects with a matching tender per month, from 12 months before to 24 months after the award. Same gmina peaks at ${peak.toFixed(1)}% in month +${H.peak_month}; the neighbouring gmina stays below half a percent.`}>
        <rect x={xs(iLo)} y={top} width={xs(iHi + 1) - xs(iLo)} height={base - top} fill="#E6F6EE" />
        <text x={xs(iLo) + 4} y={top - 10} fontFamily="var(--font-mono)" fontSize="13" letterSpacing="0.5" fill="#0B6E45">Half of tenders: +{LO}–{HI} mo</text>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={padL} x2={w - padR} y1={y(t)} y2={y(t)} stroke={t === 0 ? "#0A0A0A" : "#E4E4E4"} strokeWidth={t === 0 ? 1.5 : 1} />
            <text x={padL - 8} y={y(t) + 4} textAnchor="end" fontFamily="var(--font-mono)" fontSize="13" fill="#3A3A3A">{t}%</text>
          </g>
        ))}
        {hov !== null && <rect x={xs(hov)} y={top} width={step} height={base - top} fill="#0A0A0A" opacity={0.05} />}
        {PTS.map((p, i) => (
          <g key={p.k} transform={`translate(${-shift + bw / 2},0)`}>
            <rect x={cx(i) - bw / 2} y={y(share(p.real))} width={bw} height={base - y(share(p.real))} fill="#0E8A57" />
            <rect x={gx(i)} y={y(share(p.placebo))} width={pw} height={base - y(share(p.placebo))} fill="#3A3A3A" />
          </g>
        ))}
        {PTS.map((p, i) => p.k % 6 === 0 && (
          <text key={`t${p.k}`} x={cx(i)} y={base + 22} textAnchor="middle" fontFamily="var(--font-mono)" fontSize="13" fill={p.k === 0 ? "#0A0A0A" : "#3A3A3A"}>{p.k > 0 ? `+${p.k}` : p.k}</text>
        ))}
        <line x1={cx(i0)} x2={cx(i0)} y1={top - 26} y2={base} stroke="#0A0A0A" strokeWidth={1.5} />
        <text x={cx(i0) - 8} y={top - 14} textAnchor="end" fontFamily="var(--font-mono)" fontSize="12" letterSpacing="1" fontWeight="500" fill="#0A0A0A">GRANT AWARDED</text>
        <text x={cx(iPk) + shift + 8} y={y(peak) + 12} textAnchor="start" fontFamily="var(--font-mono)" fontSize="12" letterSpacing="1" fontWeight="500" fill="#0E8A57">SAME GMINA</text>
        {(() => { const lx = gx(iPl) - shift + bw / 2 + pw / 2; return (
          <g>
            <line x1={lx} x2={lx} y1={y(share(PTS[iPl].placebo)) - 3} y2={lblY + 6} stroke="#3A3A3A" strokeWidth={1} />
            <text x={lx + 6} y={lblY} fontFamily="var(--font-mono)" fontSize="13" fontWeight="500" fill="#3A3A3A">Neighbouring gmina: {pct(H.placebo_12m)}</text>
          </g>
        ); })()}
        <text x={w - padR} y={base + 46} textAnchor="end" fontFamily="var(--font-mono)" fontSize="13" fill="#3A3A3A">Months from award →</text>
        {PTS.map((_, i) => <rect key={`h${i}`} x={xs(i)} y={0} width={step} height={Hh - 20} fill="transparent" onMouseEnter={() => setHov(i)} />)}
      </svg>
      {hp && (
        <div className="tip-in pointer-events-none absolute z-10 -translate-x-1/2 border border-ink bg-paper px-3 py-2 whitespace-nowrap" style={{ left: Math.min(Math.max(cx(hov!), 150), w - 150), top: 44 }}>
          <p className="text-[13px] font-medium">Month {hp.k > 0 ? `+${hp.k}` : hp.k}</p>
          <p className="mono mt-0.5 text-[12px] text-flow">Same gmina: {share(hp.real).toFixed(1)}%</p>
          <p className="mono mt-0.5 text-[12px] text-ink-2">Neighbouring gmina: {share(hp.placebo).toFixed(2)}%</p>
        </div>
      )}
    </div>
  );
}

function Fig({ fig, label, tone = "flow" }: { fig: string; label: string; tone?: "flow" | "ink" | "mute" }) {
  const cls = tone === "flow" ? "text-flow" : tone === "ink" ? "text-ink" : "text-ink-2";
  return (
    <div className="border-t border-line pt-4">
      <p className={`t-fig-xl ${cls}`} style={{ fontSize: 88 }}>{fig}</p>
      <p className="t-label mt-3 text-ink-2">{label}</p>
    </div>
  );
}

/** Real: Polish government grants name the project; the BZP tender for it follows about 7 months later. */
export function GrantTender() {
  return (
    <section aria-labelledby="grant-tender-title" id="grant-tender" className="scroll-mt-24 border-t border-ink">
      <div className="page py-6 md:pt-7 md:pb-10">
        <p className="t-label text-ink">Grant → tender · Poland · {H.projects_scored.toLocaleString("en-GB")} projects, {G.period.grants.slice(0, 4)}–{G.period.grants.slice(-5, -3)}</p>

        <h2 id="grant-tender-title" className="t-display-sm mt-4">The grant today.<br />The tender, typically {H.median_lag_months} months later.</h2>

        <div className="mt-8 grid gap-12 md:grid-cols-[minmax(0,1fr)_minmax(0,3fr)]">
          <div className="flex flex-col gap-6">
            <Fig fig={pct(H.within_12m)} label="Tendered within 12 months" />
            <Fig fig={`${H.median_lag_months} mo`} label="Typical wait" tone="ink" />
            <Fig fig={pct(H.placebo_12m)} label="Same test, neighbouring gmina" tone="mute" />
          </div>
          <div className="min-w-0 overflow-hidden">
            <p className="t-meta mb-2 text-ink-2">Share of grant projects with a matching tender, by month</p>
            <EventChart />
          </div>
        </div>

        <ol className="mt-4 grid gap-6 border-t border-ink pt-4 md:grid-cols-3">
          {CASES.map(({ gmina, short, e }) => {
            const url = bzpNoticeUrl(e);
            return (
              <li key={gmina} className="flex items-baseline justify-between gap-4">
                <div className="min-w-0">
                  <p className="t-meta text-ink-2">{gmina} · {e.award_date.slice(0, 4)}</p>
                  <p className="t-body mt-1">{short}</p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="t-fig-sm text-flow">+{e.lag_months} mo</p>
                  {url && <a href={url} target="_blank" rel="noopener noreferrer" className="t-meta mt-1 inline-block text-ink underline underline-offset-4">Tender ↗</a>}
                </div>
              </li>
            );
          })}
        </ol>

        <div className="mt-5 flex flex-wrap items-baseline gap-x-2 gap-y-2">
          <p className="t-meta text-ink-2">
            Source: <a href={G.source.grants.urls[0].url} target="_blank" rel="noopener noreferrer" className="text-ink underline underline-offset-4">gov.pl grant lists ↗</a> · <a href={G.source.notices.url} target="_blank" rel="noopener noreferrer" className="text-ink underline underline-offset-4">BZP tenders ↗</a> · grants {G.period.grants.slice(0, 4)}–{G.period.grants.slice(-5, -3)}, tenders to {fmtDate(G.as_of)} ·
          </p>
          <details className="t-meta text-ink-2">
            <summary className="cursor-pointer list-none text-ink [&::-webkit-details-marker]:hidden">▸ <span className="underline underline-offset-4">Method</span></summary>
            <p className="t-body mt-3 max-w-[90ch] normal-case tracking-normal">
              Polski Ład (PIS 1–9) and RPOZ grants, {G.period.grants}. Each project name is matched to the same gmina&apos;s tender titles on BZP, Poland&apos;s national board for tenders below the EU threshold.
              Check: the same project matched against the next gmina in the voivodeship. Months after +12 rest on fewer projects.
            </p>
          </details>
        </div>
      </div>
    </section>
  );
}
