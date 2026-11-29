"use client";
import { useState, type ReactNode } from "react";
import { PageHeader } from "@/components/app/AppShell";
import { REAL_META } from "@/data/real";
import { REAL_GRANTS } from "@/data/real/grants";
import { COVERAGE } from "@/data/coverage";
import { isFound, MODEL, type Num } from "@/data/model";
import { FEATURE_PLAIN as PLAIN, HORIZON, LEADS, TUNE_LEAD, fmtMonth } from "@/lib/real";

const M = MODEL;
const DASH = "—";
const pct = (v: Num | undefined) => (v == null ? DASH : `${Math.round(v * 100)}%`);
const dec2 = (v: Num | undefined) => (v == null ? DASH : v.toFixed(2));
const n0 = (v: number) => v.toLocaleString("en-US");
const big = (v: number) => (v >= 1e6 ? `${(v / 1e6).toFixed(2)}M` : v >= 1e5 ? `${Math.round(v / 1e3)}k` : n0(v));

/* ---------------- numbers (all from the JSON files) ---------------- */
const LEAD = TUNE_LEAD; // the furthest lead with the list-size tables
const HL = HORIZON.leads[LEAD];
const TED = (REAL_META.sources as { record_notices?: number } | undefined)?.record_notices ?? 0;
const DATASET = REAL_META.dataset.notices;
const TOPK = HL?.model.topk ?? {};
const TOPK_EXACT = HL?.model.topk_exact_month ?? {};
const PICKS = Object.keys(TOPK).map(Number).sort((a, b) => a - b).filter((k) => [100, 500, 2000, 5000].includes(k));
const ROWS_PICKS = PICKS.length ? PICKS : Object.keys(TOPK).map(Number).sort((a, b) => a - b);
const CEILING = COVERAGE.protocols.ted2026?.universes.full.ceiling ?? COVERAGE.protocols.archive.universes.full.ceiling ?? null;

const INPUTS = [...M.features].sort((a, b) => Math.abs(b.coef) - Math.abs(a.coef));
const INPUT_MAX = Math.max(0.01, ...INPUTS.map((f) => Math.abs(f.coef)));

/** Plain names for the tested ideas (model.json tested_sources keys), plus the grant test (grants.json). */
const IDEA_NAME: Record<string, string> = {
  pl_plans: "Polish procurement plans", eib: "EIB loans", cohesion: "EU cohesion projects", rrf: "Recovery-fund payments",
  seasonality: "Calendar seasons", year_end: "Year-end spending rush", first_works: "First-ever works tender after EU funding",
};
/** Hidden from the list: the EU-money-cycle tests (removed from the site) and first_works (its lift was not specific to works or funding). */
const EU_MONEY = ["money_cycle", "eu_profile", "value", "first_works"];
const IDEAS = [
  { name: "Polish government grants", found: true },
  ...M.tested_sources.filter((t) => !EU_MONEY.includes(t.key)).map((t) => ({ name: IDEA_NAME[t.key] ?? t.label.replace(/\s*\(.*\)/, ""), found: isFound(t.verdict) })),
];

/* ---------------- parts ---------------- */
function Section({ id, title, lead, children }: { id: string; title: ReactNode; lead?: ReactNode; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="border-t border-ink">
      <div className="page py-10 md:py-14">
        <h2 id={id} className="t-display-sm max-w-[22ch]">{title}</h2>
        {lead && <p className="mt-4 max-w-[60ch] text-[19px] leading-snug text-ink-2">{lead}</p>}
        <div className="mt-8">{children}</div>
      </div>
    </section>
  );
}

function Calibration() {
  const bins = M.calibration.filter((b) => b.predicted != null && b.observed != null);
  const S = 300, P = 40;
  const s = (v: number) => P + v * (S - P - 10);
  const ys = (v: number) => S - P - v * (S - P - 10) + 10;
  if (!bins.length) return null;
  return (
    <svg viewBox={`0 0 ${S} ${S}`} className="w-full max-w-[340px]" role="img"
      aria-label={`Chance we gave vs share that happened: ${bins.map((b) => `${pct(b.predicted)} said, ${pct(b.observed)} happened`).join("; ")}`}>
      {[0, 0.5, 1].map((v) => (
        <g key={v}>
          <line x1={s(0)} x2={s(1)} y1={ys(v)} y2={ys(v)} stroke={v === 0 ? "#0A0A0A" : "#E4E4E4"} />
          <line x1={s(v)} x2={s(v)} y1={ys(0)} y2={ys(1)} stroke={v === 0 ? "#0A0A0A" : "#E4E4E4"} />
          <text x={s(0) - 6} y={ys(v) + 4} textAnchor="end" fontFamily="var(--font-body)" fontSize={13} fill="#3A3A3A">{v * 100}%</text>
          <text x={s(v)} y={ys(0) + 20} textAnchor="middle" fontFamily="var(--font-body)" fontSize={13} fill="#3A3A3A">{v * 100}%</text>
        </g>
      ))}
      <line x1={s(0)} y1={ys(0)} x2={s(1)} y2={ys(1)} stroke="#8A8A8A" strokeDasharray="4 3" />
      <polyline points={bins.map((b) => `${s(b.predicted!).toFixed(1)},${ys(b.observed!).toFixed(1)}`).join(" ")} fill="none" stroke="#0E8A57" strokeWidth={2} />
      {bins.map((b) => <circle key={b.lo} cx={s(b.predicted!)} cy={ys(b.observed!)} r={4} fill="#0E8A57" stroke="#fff" />)}
    </svg>
  );
}

/** Method comparison on the headline test (horizon.json methods): 3-month window, by lead, buyers we scored. */
type LeadMethod = { key: string; label: string; ap: Num; p_at_20: Num; p_at_100: Num; p_at_500: Num; p_at_2000: Num; brier_skill: Num };
type MethodsFile = { archive: Record<string, LeadMethod[]>; check2026?: Record<string, { tests: string[]; methods: LeadMethod[] }> };
const METHODS = (HORIZON as unknown as { methods?: MethodsFile }).methods;

function MethodTable({ rows, caption }: { rows: LeadMethod[]; caption: string }) {
  const best = rows.find((r) => r.key === "model")?.key;
  const cols: { k: keyof LeadMethod; h: string; f: (v: Num) => string }[] = [
    { k: "ap", h: "AP", f: dec2 }, { k: "p_at_20", h: "Top 20", f: pct }, { k: "p_at_100", h: "Top 100", f: pct },
    { k: "p_at_500", h: "Top 500", f: pct }, { k: "p_at_2000", h: "Top 2,000", f: pct }, { k: "brier_skill", h: "Brier skill", f: dec2 },
  ];
  const shown = cols.filter((c) => rows.some((r) => r[c.k] != null));
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[520px]">
        <caption className="pb-2 text-left text-[14px] text-ink-2">{caption}</caption>
        <thead><tr className="border-b border-ink text-[13px] text-ink-2"><th className="py-2 text-left font-normal">Method</th>{shown.map((c) => <th key={c.k} className="py-2 text-right font-normal">{c.h}</th>)}</tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} className="border-b border-line">
              <td className={`py-2 text-[14px] ${r.key === best ? "font-medium" : "text-ink-2"}`}>{r.label}</td>
              {shown.map((c) => <td key={c.k} className={`mono py-2 text-right text-[13px] ${r.key === best ? "font-medium text-flow" : "text-ink-2"}`}>{c.f(r[c.k] as Num)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** One switch for how far ahead; the archive table and, where it can be scored, the 2026 check. */
function MethodTables() {
  const leads = METHODS ? Object.keys(METHODS.archive).sort((a, b) => Number(a) - Number(b)) : [];
  const [lead, setLead] = useState(leads.includes(TUNE_LEAD) ? TUNE_LEAD : leads[leads.length - 1]);
  if (!METHODS || !lead) return null;
  const c26 = METHODS.check2026?.[lead];
  const span = (t: string[]) => `${fmtMonth(t[0].slice(0, 7))} – ${fmtMonth(t[t.length - 1].slice(0, 7))}`;
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="How far ahead">
        {leads.map((l) => (
          <button key={l} type="button" onClick={() => setLead(l)} aria-pressed={l === lead}
            className={`border px-3 py-1.5 text-[14px] ${l === lead ? "border-ink bg-ink text-paper" : "border-line text-ink-2 hover:border-ink"}`}>
            {l} months ahead
          </button>
        ))}
      </div>
      <MethodTable rows={METHODS.archive[lead]} caption={`Test months ${span(HORIZON.tests)} · ${lead} months ahead · 3-month window`} />
      {c26 ? <MethodTable rows={c26.methods} caption={`2026 check · ${span(c26.tests)} · ${lead} months ahead · 3-month window`} />
        : <p className="text-[14px] text-ink-2">2026 check: not yet possible {lead} months ahead (its tenders haven&apos;t happened yet).</p>}
    </div>
  );
}

function Detail({ title, children, open = false }: { title: string; children: ReactNode; open?: boolean }) {
  return (
    <details className="group border-b border-line" open={open}>
      <summary className="flex h-16 cursor-pointer list-none items-center justify-between gap-4 text-[20px] font-medium hover:text-ink-2 [&::-webkit-details-marker]:hidden">
        {title}<span aria-hidden="true" className="mono text-[18px] transition-transform group-open:rotate-45">+</span>
      </summary>
      <div className="pb-8">{children}</div>
    </details>
  );
}

/* ---------------- page ---------------- */
/** /proof — accuracy first (horizon.json), then the details in plain words. */
export function ProofView() {
  const first = fmtMonth(HORIZON.tests[0].slice(0, 7)), last = fmtMonth(HORIZON.tests[1].slice(0, 7));
  return (
    <>
      <PageHeader kicker="Proof · tested on months the model never saw" title="Proof" />

      {/* 1 · accuracy */}
      <section aria-labelledby="acc-title" className="border-t border-ink">
        <div className="page py-10 md:py-14">
          <h2 id="acc-title" className="t-display max-w-[16ch]">{Math.round((HL?.model.p100 ?? 0) * 100)} of our top 100 came true, {LEAD} months ahead.</h2>
          <p className="mt-6 max-w-[64ch] text-[20px] leading-snug text-ink-2">
            Tested on {HORIZON.n_test_months} past months the model never saw ({first} – {last}), {big(TED)} real EU notices. Right = a tender within the predicted {HORIZON.window_months} months.
          </p>
          <div className="mt-10 grid grid-cols-2 gap-8 border-t border-ink pt-6 md:grid-cols-4">
            {LEADS.map((l) => (
              <div key={l}>
                <p className="t-fig-xl text-flow" style={{ fontSize: 96 }}>{Math.round(HORIZON.leads[l].model.p100 * 100)}</p>
                <p className="mt-3 text-[17px] text-ink-2">of 100 · {l} months ahead</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 2 · list size */}
      <Section id="list-title" title="Pick more, catch more, be right less often."
        lead={`Each month we rank every buyer + category. Take more of the list and you catch more tenders, but fewer of your picks come true. ${LEAD} months ahead.`}>
        <table className="w-full max-w-[960px]">
          <thead>
            <tr className="border-b border-ink text-left text-[16px] text-ink-2">
              <th className="py-3 font-normal">Picks a month</th>
              <th className="py-3 text-right font-normal">Came true · within {HORIZON.window_months} months</th>
              <th className="py-3 text-right font-normal">Came true · exact month</th>
              <th className="py-3 text-right font-normal">Share of all tenders caught</th>
            </tr>
          </thead>
          <tbody>
            {ROWS_PICKS.map((k) => (
              <tr key={k} className="border-b border-line">
                <td className="py-4 text-[28px] font-medium tabular-nums">{n0(k)}</td>
                <td className="py-4 text-right text-[28px] font-medium text-flow tabular-nums">{pct(TOPK[k]?.right)}</td>
                <td className="py-4 text-right text-[28px] tabular-nums">{pct(TOPK_EXACT[k]?.right)}</td>
                <td className="py-4 text-right text-[28px] text-ink-2 tabular-nums">{pct(TOPK[k]?.caught)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>

      {/* 3 · vs a simple guess */}
      <Section id="guess-title" title="Compared with a simple guess."
        lead="The simple guess: buyers that were active last year. On the top 100 we are about level with it. Over the whole list, ours puts real tenders higher at every lead.">
        <table className="w-full max-w-[960px]">
          <thead>
            <tr className="border-b border-ink text-left text-[16px] text-ink-2">
              <th className="py-3 font-normal">How far ahead</th>
              <th className="py-3 text-right font-normal">Top 100 came true · ours</th>
              <th className="py-3 text-right font-normal">· simple guess</th>
              <th className="py-3 text-right font-normal">Whole list (1 = perfect) · ours</th>
              <th className="py-3 text-right font-normal">· simple guess</th>
            </tr>
          </thead>
          <tbody>
            {LEADS.map((l) => {
              const h = HORIZON.leads[l];
              return (
                <tr key={l} className="border-b border-line text-[20px] tabular-nums">
                  <td className="py-3">{l} months</td>
                  <td className="py-3 text-right font-medium text-flow">{pct(h.model.p100)}</td>
                  <td className="py-3 text-right text-ink-2">{pct(h.calls_12m.p100)}</td>
                  <td className="py-3 text-right font-medium text-flow">{dec2(h.model.ap)}</td>
                  <td className="py-3 text-right text-ink-2">{dec2(h.calls_12m.ap)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Section>

      {/* 4 · details */}
      <Section id="details-title" title="Details">
        <div className="max-w-[960px] border-t border-ink">
          <Detail title="When we say 30%, about 30% happen">
            <div className="grid items-center gap-8 md:grid-cols-[340px_1fr]">
              <Calibration />
              <p className="text-[17px] leading-snug text-ink-2">Each dot groups predictions by the chance we gave. On the dashed line, the chance is honest. Measured on the exact month.</p>
            </div>
          </Detail>
          <Detail title="How the model works">
            <p className="mb-5 text-[17px] leading-snug text-ink-2">One logistic regression over {M.features.length} plain inputs: each input gets a weight, the weighted sum becomes a chance. Trained only on months before each test month. Green raises the chance, grey lowers it.</p>
            <ul className="flex flex-col gap-2.5">
              {INPUTS.map((f) => (
                <li key={f.key} className="grid grid-cols-[minmax(0,1fr)_240px] items-center gap-6">
                  <span className="text-[16px]">{PLAIN[f.key] ?? f.label}</span>
                  <span className="relative block h-3 bg-wash"><span className={`absolute inset-y-0 left-0 ${f.coef >= 0 ? "bg-flow" : "bg-ghost"}`} style={{ width: `${(Math.abs(f.coef) / INPUT_MAX) * 100}%`, minWidth: 2 }} /></span>
                </li>
              ))}
            </ul>
          </Detail>
          <Detail title="Where we have data">
            {CEILING != null && <p className="text-[17px] leading-snug"><span className="t-fig text-flow">{pct(CEILING)}</span> of tenders came from a buyer + category we had seen in the 5 years before. The rest are new to us, and we do not predict them.</p>}
          </Detail>
          <Detail title="Data sources">
            <ul className="flex flex-col gap-2 text-[17px]">
              <li><span className="font-medium">{big(TED)}</span> notices from TED, the EU&apos;s tender site</li>
              <li><span className="font-medium">{n0(DATASET)}</span> notices in the organisers&apos; dataset</li>
              <li><span className="font-medium">{big(REAL_GRANTS.headline.bzp_notices)}</span> notices from Poland&apos;s tender portal</li>
              <li><span className="font-medium">{n0(REAL_GRANTS.headline.projects_scored)}</span> Polish government grants</li>
            </ul>
          </Detail>
          <Detail title="Ideas we tested">
            <div className="grid gap-8 md:grid-cols-2">
              <div>
                <p className="text-[15px] text-flow">✓ Helped</p>
                <ul className="mt-2 flex flex-col gap-1.5 text-[17px]">{IDEAS.filter((i) => i.found).map((i) => <li key={i.name}>{i.name}</li>)}</ul>
              </div>
              <div>
                <p className="text-[15px] text-ink-2">✕ Didn&apos;t help</p>
                <ul className="mt-2 flex flex-col gap-1.5 text-[17px] text-ink-2">{IDEAS.filter((i) => !i.found).map((i) => <li key={i.name}>{i.name}</li>)}</ul>
              </div>
            </div>
          </Detail>
          <Detail title="Method, for experts">
            <div className="flex flex-col gap-8">
              <p className="text-[15px] leading-snug text-ink-2">
                Same test as the accuracy above: one model per lead, each month predicted using only earlier months; a pick is right if the tender comes within the 3-month window; scored on every buyer + category with a tender in the {HORIZON.lookback_months} months before the prediction date. Top N = share of the N highest picks that came true.
              </p>
              <MethodTables />
            </div>
          </Detail>
        </div>
      </Section>
    </>
  );
}
