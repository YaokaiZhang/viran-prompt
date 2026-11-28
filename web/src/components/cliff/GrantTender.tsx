"use client";
import { useState } from "react";
import { REAL_GRANTS, bzpNoticeUrl, type GrantExample } from "@/data/real/grants";
import { fmtDate } from "@/lib/real";
import { useWidth } from "@/lib/hooks";

const G = REAL_GRANTS;
const H = G.headline;
const pct = (v: number) => `${Math.round(v * 100)}%`;
const pln = (v: number) => (v >= 1e6 ? `${(v / 1e6).toFixed(v >= 1e7 ? 0 : 1)}m zł` : `${Math.round(v / 1e3)}k zł`);
const ym = (d: string) => fmtDate(d).replace(/^\d+ /, "");
const [LO, HI] = H.lag_iqr;

/** Projects with a matching BZP notice in month k after the grant, per 1,000 projects: real gmina vs placebo gmina. */
function EventChart() {
  const { ref, w: mw } = useWidth<HTMLDivElement>(1200);
  const w = Math.max(320, mw);
  const Hh = 300, base = 250, top = 36, padL = 40, padR = 8;
  const pts = G.curve;
  const peak = Math.max(...pts.map((p) => p.real));
  const max = Math.ceil(peak / 50) * 50;
  const ticks = Array.from({ length: max / 50 + 1 }, (_, i) => i * 50);
  const step = (w - padL - padR) / pts.length;
  const bw = Math.max(2, step * 0.36);
  const xs = (i: number) => padL + i * step;
  const y = (v: number) => base - (Math.min(v, max) / max) * (base - top);
  const i0 = pts.findIndex((p) => p.k === 0);
  const iLo = pts.findIndex((p) => p.k === LO), iHi = pts.findIndex((p) => p.k === HI);
  const [hov, setHov] = useState<number | null>(null);
  const hp = hov !== null ? pts[hov] : null;
  return (
    <div ref={ref} className="relative w-full" onMouseLeave={() => setHov(null)}>
      <svg width={w} height={Hh} viewBox={`0 0 ${w} ${Hh}`} role="img"
        aria-label={`Projects with a matching tender per month around the grant award, per 1,000 projects. Real gmina peaks at ${Math.round(peak)} in month +${H.peak_month}; the neighbouring gmina stays below ${Math.ceil(Math.max(...pts.map((p) => p.placebo)))}.`}>
        <rect x={xs(iLo)} y={top - 6} width={xs(iHi + 1) - xs(iLo)} height={base - top + 6} fill="#E6F6EE" />
        <text x={xs(iLo) + 6} y={top + 8} fontFamily="var(--font-mono)" fontSize="10" letterSpacing="1" fill="#0E8A57">MIDDLE HALF OF TENDERS · +{LO} TO +{HI} MONTHS</text>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={padL} x2={w - padR} y1={y(t)} y2={y(t)} stroke={t === 0 ? "#0A0A0A" : "#E4E4E4"} strokeWidth={t === 0 ? 1.5 : 1} />
            <text x={padL - 8} y={y(t) + 4} textAnchor="end" fontFamily="var(--font-mono)" fontSize="11" fill="#3A3A3A">{t}</text>
          </g>
        ))}
        {hov !== null && <rect x={xs(hov)} y={top - 6} width={step} height={base - top + 6} fill="#0A0A0A" opacity={0.05} />}
        {pts.map((p, i) => {
          const cx = xs(i) + step / 2;
          return (
            <g key={p.k}>
              <rect x={cx - bw - 0.5} y={y(p.real)} width={bw} height={base - y(p.real)} fill="#0E8A57" />
              <rect x={cx + 0.5} y={y(p.placebo)} width={bw} height={base - y(p.placebo)} fill="#8A8A8A" />
              {p.k % 6 === 0 && (
                <text x={cx} y={base + 18} textAnchor="middle" fontFamily="var(--font-mono)" fontSize="11" fill={p.k === 0 ? "#0A0A0A" : "#3A3A3A"}>{p.k > 0 ? `+${p.k}` : p.k}</text>
              )}
            </g>
          );
        })}
        <line x1={xs(i0)} x2={xs(i0)} y1={top - 30} y2={base} stroke="#0A0A0A" strokeWidth={1} strokeDasharray="2 3" />
        <text x={xs(i0) - 6} y={top - 20} textAnchor="end" fontFamily="var(--font-mono)" fontSize="11" letterSpacing="1" fill="#0A0A0A">GRANT AWARDED</text>
        <text x={w - padR} y={base + 38} textAnchor="end" fontFamily="var(--font-mono)" fontSize="10" letterSpacing="1" fill="#3A3A3A">MONTHS FROM AWARD →</text>
        {pts.map((_, i) => <rect key={`h${i}`} x={xs(i)} y={0} width={step} height={Hh - 20} fill="transparent" onMouseEnter={() => setHov(i)} />)}
      </svg>
      {hp && (
        <div className="tip-in pointer-events-none absolute z-10 -translate-x-1/2 border border-ink bg-paper px-3 py-2 whitespace-nowrap" style={{ left: Math.min(Math.max(xs(hov!) + step / 2, 150), w - 150), top: 40 }}>
          <p className="text-[13px] font-medium">Month {hp.k > 0 ? `+${hp.k}` : hp.k} after the award</p>
          <p className="mono mt-0.5 text-[12px] text-flow">Same gmina: {hp.real.toFixed(1)} per 1,000 projects</p>
          <p className="mono mt-0.5 text-[12px] text-ink-2">Neighbouring gmina: {hp.placebo.toFixed(1)} per 1,000</p>
          <p className="mono mt-0.5 text-[12px] text-ink-2">{hp.exposure.toLocaleString("en-GB")} projects with data for this month</p>
        </div>
      )}
    </div>
  );
}

function Tile({ fig, title, note, tone = "flow" }: { fig: string; title: string; note: string; tone?: "flow" | "ink" }) {
  return (
    <div>
      <h3 className="t-label text-ink-2">{title}</h3>
      <p className={`t-fig mt-3 ${tone === "flow" ? "text-flow" : "text-ink"}`}>{fig}</p>
      <p className="t-body mt-2 text-ink-2">{note}</p>
    </div>
  );
}

function ExampleRow({ e }: { e: GrantExample }) {
  const url = bzpNoticeUrl(e);
  return (
    <li className="grid grid-cols-[minmax(140px,1.1fr)_minmax(0,2.4fr)_minmax(0,2.4fr)_70px_150px] gap-4 border-b border-line py-3 text-[13px] leading-snug">
      <div>
        <p className="font-medium">{e.gmina}</p>
        <p className="t-meta mt-1 text-ink-2">{e.voivodeship}</p>
      </div>
      <div>
        <p className="t-meta text-ink-2">{e.edition} · {ym(e.award_date)} · {pln(e.amount_pln)}</p>
        <p className="mt-1">{e.project}</p>
      </div>
      <div>
        <p className="t-meta text-ink-2">BZP notice · {fmtDate(e.notice_date)}</p>
        <p className="mt-1">{e.notice_title}</p>
      </div>
      <p className="t-fig-sm self-start pt-[18px] text-flow">+{e.lag_months} mo</p>
      <p className="t-meta self-start pt-[18px]">
        {url ? <a href={url} target="_blank" rel="noopener noreferrer" className="text-ink underline underline-offset-4">{e.notice_number ?? "Notice"} ↗</a> : <span className="text-ink-2">{e.notice_number ?? "–"}</span>}
      </p>
    </li>
  );
}

/** Real: Polish government grants name the project; the BZP tender for it follows about 7 months later. */
export function GrantTender() {
  const [all, setAll] = useState(false);
  const shown = all ? G.examples : G.examples.filter((_, i) => i % 3 === 0);
  const before = G.windows.find((x) => x.to < 0)!;
  return (
    <section aria-labelledby="grant-tender-title" id="grant-tender" className="scroll-mt-24 border-t border-ink">
      <div className="page py-6 md:py-10">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 id="grant-tender-title" className="t-label text-ink">Real: grant → tender, Poland {G.period.grants.slice(0, 4)}–{G.period.notices.slice(-7, -3)}</h2>
          <span className="t-meta inline-flex h-6 items-center gap-1.5 border border-flow px-2 text-flow"><span aria-hidden="true" className="inline-block size-1.5 rounded-full bg-flow-bright" />Real data · {H.projects_scored.toLocaleString("en-GB")} grant projects, {Math.round(H.bzp_notices / 1000)}k BZP notices</span>
        </div>
        <p className="t-h3 mt-5 max-w-[40ch]">The grant names the project. The tender follows about {H.median_lag_months} months later.</p>
        <p className="t-body mt-3 max-w-[90ch] text-ink-2">
          When the Polish government gives a gmina a grant, the list says what it is for: “a sports hall in Żabia Wola”, “the Kałduny–Dobrzelów road”.
          We looked for that project name in the same gmina&apos;s tenders on BZP, Poland&apos;s national notice board. Within a year, {pct(H.within_12m)} of the projects had a tender with the same name.
          For a neighbouring gmina, used as a check, it was {pct(H.placebo_12m)}. Before the grant, only {pct(before.real)} did.
        </p>

        <div className="mt-6 grid gap-6 border-t border-line pt-6 md:grid-cols-4">
          <Tile fig={pct(H.within_12m)} title="Tendered within 12 months" note={`Of grant projects, a tender for the same project appeared within a year. Neighbouring gmina: ${pct(H.placebo_12m)}.`} />
          <Tile fig={pct(H.within_18m)} title="Tendered within 18 months" note={`Neighbouring gmina: ${pct(H.placebo_18m)}. ${pct(H.works_share)} of these tenders are for works.`} />
          <Tile fig={`${H.median_lag_months} months`} title="Typical wait" tone="ink" note={`Median time from grant to first tender. Half of tenders come between month ${LO} and ${HI}; the busiest month is +${H.peak_month}.`} />
          <div className="border border-ink p-4">
            <h3 className="t-label text-ink">For bidders</h3>
            <p className="t-body mt-2">When a gmina gets a grant for project X, expect a tender for X in about {LO}–{HI} months.</p>
            <p className="t-meta mt-3 text-ink-2">“Any works tender from this gmina” is no signal: {(H.any_works_call_12m * 100).toFixed(1)}% post one within a year anyway. The value is knowing which project, and when.</p>
          </div>
        </div>

        <div className="mt-8 mb-3 flex flex-wrap items-baseline justify-between gap-3">
          <h3 className="t-label text-ink-2">Projects with a matching tender in each month, per 1,000 grant projects</h3>
          <div className="t-meta flex flex-wrap items-center gap-4 text-ink-2">
            <span className="inline-flex items-center gap-1.5"><span className="inline-block h-3 w-2.5 bg-flow" />Same gmina as the grant</span>
            <span className="inline-flex items-center gap-1.5"><span className="inline-block h-3 w-2.5 bg-mute" />Neighbouring gmina (check)</span>
            <span>Hover a month</span>
          </div>
        </div>
        <EventChart />

        <div className="mt-8 grid gap-6 md:grid-cols-[2fr_1fr]">
          <div>
            <h3 className="t-label text-ink-2">Share of projects with a matching tender, by time window</h3>
            <table className="mt-3 w-full text-[13px]">
              <thead>
                <tr className="t-meta border-b border-ink text-left text-ink-2">
                  <th className="py-2 font-normal">Window</th><th className="py-2 font-normal">Same gmina</th><th className="py-2 font-normal">Neighbouring gmina</th>
                </tr>
              </thead>
              <tbody>
                {G.windows.map((x) => (
                  <tr key={x.label} className="border-b border-line">
                    <td className="py-2">{x.label}</td>
                    <td className="mono py-2 text-flow">{(x.real * 100).toFixed(1)}%</td>
                    <td className="mono py-2 text-ink-2">{(x.placebo * 100).toFixed(1)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div>
            <h3 className="t-label text-ink-2">Within 12 months, by programme</h3>
            <ul className="mt-3">
              {G.by_edition.map((e) => (
                <li key={e.edition} className="grid grid-cols-[56px_1fr_40px] items-center gap-3 border-b border-line py-1.5 text-[13px]">
                  <a href={e.url} target="_blank" rel="noopener noreferrer" title={e.name} className="mono underline underline-offset-4">{e.edition}</a>
                  <span className="relative h-2.5 bg-line"><span className={`absolute inset-y-0 left-0 ${e.real_12m < 0.5 ? "bg-stop" : "bg-flow"}`} style={{ width: `${e.real_12m * 100}%` }} /></span>
                  <span className="mono text-right">{pct(e.real_12m)}</span>
                </li>
              ))}
            </ul>
            <p className="t-meta mt-2 text-ink-2">PIS 9 = street lighting · RPOZ = monuments</p>
          </div>
        </div>

        <div className="mt-8 mb-2 flex flex-wrap items-baseline justify-between gap-3">
          <h3 className="t-label text-ink-2">Worked cases: grant → tender ({shown.length} of {G.examples.length})</h3>
          <button type="button" onClick={() => setAll((v) => !v)} className="tap t-label underline underline-offset-4">{all ? "Show fewer" : `Show all ${G.examples.length}`}</button>
        </div>
        <div className="overflow-x-auto">
          <div className="min-w-[1000px]">
            <div className="t-meta grid grid-cols-[minmax(140px,1.1fr)_minmax(0,2.4fr)_minmax(0,2.4fr)_70px_150px] gap-4 border-b border-ink pb-2 text-ink-2">
              <span>Gmina</span><span>Grant: programme · award · amount · project</span><span>Tender on BZP</span><span>Wait</span><span>Notice</span>
            </div>
            <ol>{shown.map((e) => <ExampleRow key={`${e.gmina}-${e.notice_number}`} e={e} />)}</ol>
          </div>
        </div>

        <div className="mt-8 border border-line bg-wash p-5">
          <h3 className="t-label text-ink">Honest notes</h3>
          <ul className="t-body mt-3 grid list-disc gap-x-8 gap-y-2 pl-5 text-ink-2 md:grid-cols-2">
            <li>These programmes ended in 2023. This shows how the mechanism works on past grants; reading live grant lists is the next step.</li>
            <li>BZP is Poland&apos;s national board for tenders below the EU threshold. Most of these projects are small, so their tenders never reach TED.</li>
            <li>Monuments (RPOZ, {pct(G.by_edition.find((e) => e.edition === "RPOZ")?.real_12m ?? 0)} within 12 months) and street lighting (PIS 9, {pct(G.by_edition.find((e) => e.edition === "PIS 9")?.real_12m ?? 0)}) match less often. Much monument money is passed on to parishes and other owners, who tender it themselves; lighting titles are generic, so the name match is weaker (the check gmina matches {pct(G.by_edition.find((e) => e.edition === "PIS 9")?.placebo_12m ?? 0)} there).</li>
            <li>Our first test used TED only and found nothing. That was expected in hindsight: these projects are mostly below the EU threshold, so their tenders appear only on BZP.</li>
          </ul>
        </div>

        <p className="t-meta mt-4 max-w-[130ch] text-ink-2">
          Source: grant lists from the <a href={G.source.grants.urls[0].url} target="_blank" rel="noopener noreferrer" className="text-ink underline underline-offset-4">Prime Minister&apos;s Chancellery, gov.pl ↗</a> (Polski Ład PIS editions 1–9, RPOZ);
          tenders from <a href={G.source.notices.url} target="_blank" rel="noopener noreferrer" className="text-ink underline underline-offset-4">BZP, ezamowienia.gov.pl ↗</a>, notices {G.period.notices}.
          Data as of {fmtDate(G.as_of)}. Match: project name vs notice titles of the same gmina ({H.gminas_matched.toLocaleString("en-GB")} of {H.gminas_total.toLocaleString("en-GB")} gminas found on BZP), weighted towards rare words such as village or street names.
          Check: the same project scored against the next gmina in the same voivodeship. Window shares count only projects whose data covers the whole window, so months after +12 rest on fewer projects.
        </p>
      </div>
    </section>
  );
}
