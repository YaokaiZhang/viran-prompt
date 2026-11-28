"use client";
import Link from "next/link";
import type { ReactNode } from "react";
import { PageHeader } from "@/components/app/AppShell";
import { RuleTag } from "@/components/shared/Rule";
import { Term } from "@/components/shared/Term";
import type backtestJson from "@/data/backtest.json";
import { REAL_CASES, REAL_META, type Case, type RuleKey } from "@/data/real";
import { countryName, fmtDate, RULE_SHORT, sourceName } from "@/lib/real";

type Backtest = typeof backtestJson;
const MONTHS = ["Dec", "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov"];
/** Short on-screen name for the naive baseline; the full definition (baseline_label) sits behind it. */
const GUESS = "Repeat-buyer guess";
const pct1 = (v: number) => `${v.toFixed(1)}%`;
const share1 = (v: number) => `${(v * 100).toFixed(1)}%`;
const n0 = (v: number) => v.toLocaleString("en-US");
const WAIT_HATCH = "repeating-linear-gradient(135deg, #E4E4E4 0 1px, transparent 1px 7px)";

/** The rolling test as a staircase: one row per cut-off. Black = seen, hatched = hidden, green = the month scored. */
function Staircase({ b }: { b: Backtest }) {
  const first = MONTHS.indexOf(b.monthly[0].cutoff.split(" ")[1]);
  const lead = b.rolling.lead_months;
  return (
    <div className="w-full">
      <div className="mb-2 grid grid-cols-[96px_1fr] gap-3">
        <span className="t-meta text-mute">Cut-off</span>
        <div className="grid grid-cols-12">{MONTHS.map((m) => <span key={m} className="t-meta text-center text-mute">{m}</span>)}</div>
      </div>
      <ol className="flex flex-col gap-1.5">
        {b.monthly.map((m, i) => {
          const cut = first + i;
          return (
            <li key={m.month} className="grid grid-cols-[96px_1fr] items-center gap-3">
              <span className="t-meta text-stop">{m.cutoff}</span>
              <div className="grid h-5 grid-cols-12 gap-px">
                {MONTHS.map((mm, j) => (
                  <span key={mm} className={j < cut ? "bg-ink" : j === cut + lead ? "border-2 border-flow-bright" : "border border-dashed border-ghost"}
                    style={j >= cut && j !== cut + lead ? { backgroundImage: WAIT_HATCH } : undefined} />
                ))}
              </div>
            </li>
          );
        })}
      </ol>
      <div className="t-meta mt-4 flex flex-wrap gap-x-6 gap-y-2 text-ink-2">
        <span className="inline-flex items-center gap-2"><span className="inline-block size-3 bg-ink" />Seen</span>
        <span className="inline-flex items-center gap-2"><span className="inline-block size-3 border border-dashed border-ghost" style={{ backgroundImage: WAIT_HATCH }} />Hidden</span>
        <span className="inline-flex items-center gap-2"><span className="inline-block size-3 border-2 border-flow-bright" />Scored, {lead} months later</span>
      </div>
    </div>
  );
}

/* ---------------- verdict tiles ---------------- */
function MiniBar({ label, v, max, fmt, strong, ceiling }: { label: string; v: number; max: number; fmt: (v: number) => string; strong?: boolean; ceiling?: number }) {
  return (
    <div className="grid grid-cols-[112px_1fr_52px] items-center gap-2">
      <span className={`t-meta truncate ${strong ? "text-ink" : "text-ink-2"}`}>{label}</span>
      <span className="relative block h-3.5">
        {ceiling !== undefined && <span className="absolute inset-y-0 left-0 border border-dashed border-mute" style={{ width: `${(ceiling / max) * 100}%` }} title={`Ceiling: ${fmt(ceiling)}`} />}
        <span className={`absolute inset-y-0 left-0 ${strong ? "bg-ink" : "bg-ghost"}`} style={{ width: `${Math.min(100, (v / max) * 100)}%`, minWidth: 2 }} />
      </span>
      <span className="mono text-right text-[13px]">{fmt(v)}</span>
    </div>
  );
}

function Tile({ q, big, sub, verdict, tone, children }: { q: string; big: ReactNode; sub: ReactNode; verdict: ReactNode; tone: "win" | "loss"; children?: ReactNode }) {
  return (
    <article className="flex flex-col gap-3 border-t-2 pt-4" style={{ borderColor: tone === "win" ? "var(--color-flow)" : "var(--color-ink)" }}>
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="t-label text-ink-2">{q}</h3>
        <span className={`t-meta ${tone === "win" ? "text-flow" : "text-ink-2"}`}>{tone === "win" ? "Drawdown wins" : "Guess wins"}</span>
      </div>
      <p className={`t-fig ${tone === "win" ? "text-flow" : ""}`}>{big}<span className="mt-1.5 block text-ink-2">{sub}</span></p>
      <p className="text-[14px] leading-snug text-ink-2">{verdict}</p>
      {children && <div className="mt-auto flex flex-col gap-1.5 pt-1">{children}</div>}
    </article>
  );
}

/* ---------------- per month ---------------- */
function MonthBars({ rows, max, fmt, ceiling }: { rows: { month: string; dd: number; bl: number; ceil?: number; partial?: boolean }[]; max: number; fmt: (v: number) => string; ceiling?: boolean }) {
  return (
    <div className="grid grid-cols-6 gap-3">
      {rows.map((m) => (
        <div key={m.month} className="flex flex-col gap-1.5">
          <div className="relative flex h-36 items-end gap-1 border-b border-ink">
            {ceiling && m.ceil !== undefined && <span className="absolute inset-x-0 bottom-0 border border-b-0 border-dashed border-mute" style={{ height: `${(m.ceil / max) * 100}%` }} title={`Ceiling ${fmt(m.ceil)}`} />}
            <span className="relative z-[1] block flex-1 bg-ink" style={{ height: `${(m.dd / max) * 100}%`, minHeight: 2 }} />
            <span className="relative z-[1] block flex-1 bg-ghost" style={{ height: `${(m.bl / max) * 100}%`, minHeight: 2 }} />
          </div>
          <span className="t-meta text-ink">{m.month.slice(0, 3)}{m.partial && <span className="text-mute"> · part</span>}</span>
          <span className="mono text-[12px] leading-tight">{fmt(m.dd)}<span className="text-ink-2"> / {fmt(m.bl)}</span></span>
        </div>
      ))}
    </div>
  );
}

const Key = ({ ceiling }: { ceiling?: boolean }) => (
  <p className="t-meta flex flex-wrap gap-x-4 gap-y-1 text-ink-2">
    <span className="inline-flex items-center gap-2"><span className="inline-block size-3 bg-ink" />Drawdown</span>
    <span className="inline-flex items-center gap-2"><span className="inline-block size-3 bg-ghost" />{GUESS}</span>
    {ceiling && <span className="inline-flex items-center gap-2"><span className="inline-block h-3 w-3 border border-dashed border-mute" />Most any method could catch</span>}
  </p>
);

/* ---------------- learning ---------------- */
const RULE_ORDER: RuleKey[] = ["CADENCE", "PIN", "RELAUNCH", "EXPIRY", "NEIGHBOUR"];
function Weights({ b }: { b: Backtest }) {
  const cuts = b.self_improving.weights_by_cutoff;
  return (
    <table className="w-full table-fixed">
      <caption className="sr-only">Rule weights learned before each cut-off</caption>
      <thead>
        <tr className="t-meta text-ink-2">
          <th className="w-[132px] pb-2 text-left font-normal">Rule · cut-off</th>
          {cuts.map((c) => <th key={c.cutoff} className="pb-2 text-center font-normal">{MONTHS[Number(c.cutoff.slice(5, 7)) % 12]}</th>)}
        </tr>
      </thead>
      <tbody>
        {RULE_ORDER.map((k) => (
          <tr key={k} className="border-t border-line">
            <td className="t-meta py-2 text-ink-2">{RULE_SHORT[k]}</td>
            {cuts.map((c) => {
              const r = (c.rules as Record<string, { weight: number; on: boolean }>)[k];
              return (
                <td key={c.cutoff} className="px-0.5 py-1 text-center">
                  {r.on
                    ? <span className="mono block py-1 text-[12px]" style={{ background: `rgba(14,138,87,${Math.min(0.6, r.weight * 4)})` }}>{(r.weight * 100).toFixed(0)}%</span>
                    : <span className="t-meta block border border-dashed border-ghost py-1 text-mute" title={`Hit rate ${(r.weight * 100).toFixed(1)}%: below the guess, switched off`}>off</span>}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/* ---------------- cases ---------------- */
const HIT_ORDER: RuleKey[] = ["EXPIRY", "PIN", "RELAUNCH", "NEIGHBOUR", "CADENCE"];
/** Caveats as written by the pipeline, with the product-code jargon put plainly. */
const plain = (c: string) => c.replace(/CPV matching by division \(2 digits\) of the main CPV code/, "category matching by the first 2 digits of the main EU product code").replace(/buyer \+ CPV division/g, "buyer + category");
/** What the signal notice said, from the case's own evidence. */
const signalLine = (c: Case) => c.evidence.find((e) => e.notice_ref === c.signal?.notice_ref)?.what ?? (c.signal?.title ? `“${c.signal.title}”` : null);

function HitCard({ c }: { c: Case }) {
  const said = signalLine(c);
  return (
    <article className="flex flex-col gap-2.5 border border-line p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="t-label text-flow">✓ Came true</span>
        <RuleTag k={c.signal?.rule ?? c.rules[0]} align="right" />
      </div>
      <Link href={`/ledger/${c.buyer_slug}`} className="line-clamp-2 text-[15px] leading-snug font-medium hover:underline" title={c.buyer}>{c.buyer}</Link>
      <p className="t-meta -mt-1 text-ink-2">{countryName(c.country)} · {c.cpv_label}</p>
      {said && <p className="line-clamp-2 text-[13px] leading-snug" title={said}>{said}</p>}
      {c.signal && c.tender && (
        <div className="mt-1 grid grid-cols-[1fr_auto_1fr] items-center gap-2 border-y border-line py-2.5">
          <div><p className="t-meta text-ink-2">Signal public</p><p className="mono mt-1 text-[12px]">{fmtDate(c.signal.date)}</p></div>
          <span aria-hidden="true" className="mono text-ink-2">→</span>
          <div className="text-right"><p className="t-meta text-ink-2">Call</p><p className="mono mt-1 text-[12px]">{fmtDate(c.tender.date)}</p></div>
        </div>
      )}
      <p className="text-[13px] leading-snug text-ink-2"><span className="mono text-ink">{n0(c.lead_days ?? 0)} days</span> after the signal · flagged <span className="mono text-ink">{c.lead_days_from_cutoff} days</span> ahead</p>
      <p className="t-meta mt-auto flex gap-3 pt-1 text-ink-2">
        {c.signal?.url && <a href={c.signal.url} target="_blank" rel="noreferrer" className="underline underline-offset-4 hover:text-ink">Signal ↗</a>}
        {c.tender?.url && <a href={c.tender.url} target="_blank" rel="noreferrer" className="underline underline-offset-4 hover:text-ink">Call ↗</a>}
      </p>
    </article>
  );
}

function MissCard({ c }: { c: Case }) {
  const fa = c.outcome === "false_alarm";
  return (
    <article className="flex flex-col gap-2 border border-dashed border-ghost p-4">
      <span className="t-label text-ink-2">{fa ? "✕ False alarm" : "○ Missed"}</span>
      <Link href={`/ledger/${c.buyer_slug}`} className="text-[15px] leading-snug font-medium hover:underline">{c.buyer}</Link>
      <p className="t-meta -mt-1 text-ink-2">{countryName(c.country)} · {c.cpv_label}</p>
      <p className="text-[13px] leading-snug text-ink-2">
        {fa
          ? <>Flagged on {fmtDate(c.cutoff)} at {Math.round((c.probability ?? 0) * 100)}% a month. No call came by 26 Nov 2026.</>
          : <>A repeat buyer published a call on {fmtDate(c.tender!.date)}. No rule&apos;s window covered it; the guess would have caught it.</>}
      </p>
      {c.tender?.url && <a href={c.tender.url} target="_blank" rel="noreferrer" className="t-meta mt-auto text-ink-2 underline underline-offset-4 hover:text-ink">The call · {sourceName(c.tender.notice_ref)} ↗</a>}
    </article>
  );
}

/** /proof — the rolling backtest, as measured (src/data/backtest.json), plus real cases. */
export function ProofView({ backtest }: { backtest: Backtest }) {
  const b = backtest;
  const h = b.headline, p = b.precision, sb = b.same_budget, np = b.new_pair_lift, si = b.self_improving;
  const first = b.monthly[0].month, last = b.monthly[b.monthly.length - 1].month;
  // signals that point at one purchase first; the regular-rhythm hits last
  const hits = REAL_CASES.cases.filter((c) => c.outcome === "hit").sort((x, y) => HIT_ORDER.indexOf(x.signal?.rule ?? x.rules[0]) - HIT_ORDER.indexOf(y.signal?.rule ?? y.rules[0]));
  const misses = REAL_CASES.cases.filter((c) => c.outcome !== "hit");
  const d = REAL_META.dataset;
  const guessDef = `Flags every buyer that published a call in the same category before the cut-off. A "same month last year" guess could not be used: the EU journal's history in this data starts ${fmtDate(d.ted_from)}.`;
  const oneIn = (v: number) => Math.round(1 / v);
  const Guess = () => <Term k={guessDef}>{GUESS.toLowerCase()}</Term>;
  return (
    <>
      <PageHeader
        kicker="Proof · Replayed on real notices it had not seen"
        title="Proof"
        right={
          <div className="max-w-[48ch] md:text-right">
            <p className="t-meta inline-flex h-6 items-center border border-flow px-2 text-flow">Measured</p>
            <p className="t-body mt-3 text-ink-2">{first} – {last}, {n0(b.tenders_scored)} calls scored. Each month, Drawdown saw only notices from before a cut-off {b.rolling.lead_months} months earlier. November is partial.</p>
          </div>
        }
      />

      <section aria-labelledby="verdict-title" className="border-t border-ink">
        <div className="page py-8 md:py-10">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
            <h2 id="verdict-title" className="t-display-sm">The verdict</h2>
            <p className="t-meta text-ink-2">Compared with a <Guess />: anyone who tendered this category before</p>
          </div>
          <div className="grid gap-x-8 gap-y-10 md:grid-cols-2 xl:grid-cols-4">
            <Tile q="Flags that come true" tone="win" big={<>1 in {oneIn(p.drawdown)}</>} sub={<>vs 1 in {oneIn(p.baseline)}</>}
              verdict={<>Share of flags that became a call: {(p.drawdown / p.baseline).toFixed(1)}× the guess&apos;s.</>}>
              <MiniBar label="Drawdown" v={p.drawdown} max={0.06} fmt={share1} strong />
              <MiniBar label="Guess" v={p.baseline} max={0.06} fmt={share1} />
            </Tile>
            <Tile q="First-time buyers" tone="win" big={<>{np.drawdown.toFixed(0)}×</>} sub={<>{np.first_time_calls_flagged} of {n0(np.first_time_calls)} calls</>}
              verdict={<>When a buyer tenders a category for the first time, Drawdown is {np.drawdown.toFixed(0)}× better than a random pick, but it caught only {np.first_time_calls_flagged} of {n0(np.first_time_calls)} such calls. The guess can&apos;t flag these at all.</>} />
            <Tile q={`Calls seen ≥${h.min_lead_months} months ahead`} tone="loss" big={<>{pct1(h.drawdown_pct)}</>} sub={<>vs {pct1(h.baseline_pct)}</>}
              verdict={<>The guess catches more: it flags every repeat buyer ({n0(p.baseline_flags)} flags vs {n0(p.drawdown_flags)}). No method could pass {pct1(h.matchable_pct)} on this sample.</>}>
              <MiniBar label="Drawdown" v={h.drawdown_pct} max={12} fmt={pct1} strong ceiling={h.matchable_pct} />
              <MiniBar label="Guess" v={h.baseline_pct} max={12} fmt={pct1} ceiling={h.matchable_pct} />
            </Tile>
            <Tile q="Same number of flags" tone="loss" big={<>{pct1(sb.drawdown_pct)}</>} sub={<>vs {pct1(sb.baseline_pct)}</>}
              verdict={<>Cut to as many flags as Drawdown, the guess still catches slightly more calls.</>}>
              <MiniBar label="Drawdown" v={sb.drawdown_pct} max={12} fmt={pct1} strong />
              <MiniBar label="Guess" v={sb.baseline_pct} max={12} fmt={pct1} />
            </Tile>
          </div>
        </div>
      </section>

      <section aria-labelledby="monthly-title" className="border-t border-ink">
        <div className="page grid gap-10 py-8 md:py-10 lg:grid-cols-2 lg:gap-12">
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1">
              <h2 id="monthly-title" className="t-h3">Calls seen ≥{b.rolling.lead_months} months ahead</h2>
              <p className="t-meta text-ink-2">Share of each month&apos;s calls</p>
            </div>
            <MonthBars ceiling max={30} fmt={(v) => `${v.toFixed(1)}`}
              rows={b.monthly.map((m, i) => ({ month: m.month, dd: m.drawdown_pct, bl: m.baseline_pct, ceil: m.matchable_pct, partial: i === b.monthly.length - 1 }))} />
            <Key ceiling />
          </div>
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1">
              <h3 className="t-h3">Flags that came true</h3>
              <p className="t-meta text-ink-2">Share of flagged buyers that published that month</p>
            </div>
            <MonthBars max={0.1} fmt={(v) => (v * 100).toFixed(1)}
              rows={b.monthly.map((m, i) => ({ month: m.month, dd: m.drawdown_precision, bl: m.baseline_precision, partial: i === b.monthly.length - 1 }))} />
            <Key />
          </div>
        </div>
      </section>

      <section aria-labelledby="learn-title" className="border-t border-ink">
        <div className="page grid gap-10 py-8 md:py-10 lg:grid-cols-12 lg:gap-6">
          <div className="flex flex-col gap-4 lg:col-span-5">
            <h2 id="learn-title" className="t-display-sm">Does it learn?</h2>
            <p className="t-lead max-w-[44ch] text-ink-2">Before each cut-off it re-scores every rule on months already closed, and switches off rules that do worse than the guess.</p>
            <dl className="mt-2 grid grid-cols-3 border-t border-ink">
              <div className="border-b border-line py-3 pr-3"><dt className="t-meta text-ink-2">Flags</dt><dd className="mono mt-1 text-[15px]">{n0(si.static.flags)} → <span className="font-medium">{n0(si.learned.flags)}</span></dd></div>
              <div className="border-b border-l border-line py-3 pl-3"><dt className="t-meta text-ink-2">Came true</dt><dd className="mono mt-1 text-[15px] text-flow">{share1(si.static.precision)} → <span className="font-medium">{share1(si.learned.precision)}</span></dd></div>
              <div className="border-b border-l border-line py-3 pl-3"><dt className="t-meta text-ink-2">Calls seen</dt><dd className="mono mt-1 text-[15px]">{pct1(si.static.pct)} → <span className="font-medium">{pct1(si.learned.pct)}</span></dd></div>
            </dl>
            <p className="t-meta text-ink-2">All rules on → after learning</p>
            <p className="text-[15px] leading-snug">Learning made flags sharper, not more numerous. <span className="text-ink-2">Month to month the score did not climb ({b.monthly[0].month.slice(0, 3)} {pct1(b.monthly[0].drawdown_pct)}, {b.monthly[4].month.slice(0, 3)} {pct1(b.monthly[4].drawdown_pct)}).</span></p>
          </div>
          <div className="lg:col-span-6 lg:col-start-7">
            <p className="t-meta mb-3 text-ink-2">Each rule&apos;s hit rate, learned before each cut-off</p>
            <Weights b={b} />
          </div>
        </div>
      </section>

      <section aria-labelledby="cases-title" className="border-t border-ink">
        <div className="page py-8 md:py-10">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
            <h2 id="cases-title" className="t-display-sm">Real cases</h2>
            <p className="t-meta text-ink-2">Flagged from earlier notices only · each links to the source</p>
          </div>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {hits.map((c) => <HitCard key={c.id} c={c} />)}
          </div>
          <h3 className="t-label mt-10 mb-4 text-ink-2">Where it went wrong</h3>
          <div className="grid gap-4 md:grid-cols-3">
            {misses.map((c) => <MissCard key={c.id} c={c} />)}
          </div>
        </div>
      </section>

      <section aria-labelledby="method-title" className="border-t border-ink">
        <div className="page grid gap-10 py-8 md:py-10 lg:grid-cols-12 lg:items-center lg:gap-6">
          <div className="flex flex-col gap-3 lg:col-span-4">
            <h2 id="method-title" className="t-h3">How we tested</h2>
            <p className="t-body max-w-[42ch] text-ink-2">Pretend it is {b.rolling.first_cutoff}. Drawdown sees only older notices and flags buyer + category pairs. {b.rolling.lead_months} months later we check who really published. Then the cut-off moves one month, up to {b.rolling.last_cutoff}.</p>
          </div>
          <div className="lg:col-span-8 lg:border-l lg:border-line lg:pl-12"><Staircase b={b} /></div>
        </div>
      </section>

      <section aria-labelledby="fine-title" className="border-t border-ink">
        <div className="page grid gap-10 py-8 md:grid-cols-2 md:py-10 lg:gap-12">
          <div>
            <h2 id="fine-title" className="t-label mb-3 text-ink-2">Also measured</h2>
            <table className="w-full">
              <thead><tr className="t-meta border-b border-ink text-left text-ink-2"><th className="py-2 font-normal">Top of the list, came true</th>{b.precision_at_k.map((r) => <th key={r.k} className="text-right font-normal">Top {r.k}</th>)}</tr></thead>
              <tbody>
                <tr className="border-b border-line"><td className="t-meta py-2">Drawdown</td>{b.precision_at_k.map((r) => <td key={r.k} className={`mono text-right text-[13px] ${r.drawdown > r.baseline ? "font-medium text-flow" : ""}`}>{Math.round(r.drawdown * 100)}%</td>)}</tr>
                <tr className="border-b border-line"><td className="t-meta py-2 text-ink-2">{GUESS}</td>{b.precision_at_k.map((r) => <td key={r.k} className={`mono text-right text-[13px] ${r.baseline > r.drawdown ? "font-medium" : "text-ink-2"}`}>{Math.round(r.baseline * 100)}%</td>)}</tr>
              </tbody>
            </table>
            <p className="mt-4 text-[14px] leading-snug text-ink-2">Its % estimates are no more accurate than the guess&apos;s.</p>
          </div>
          <div>
            <h2 className="t-label mb-3 text-ink-2">Read with care</h2>
            <ul className="flex flex-col gap-2 text-[14px] leading-snug text-ink-2">
              <li>A call counts as caught when its buyer and its category (first 2 digits of the EU product code) match a flag.</li>
              {REAL_META.caveats.map((c) => <li key={c}>{plain(c)}</li>)}
            </ul>
          </div>
        </div>
      </section>
      <section aria-label="Dataset" className="border-t border-ink">
        <p className="page t-meta py-8 text-ink">
          Viran&apos;s dataset: {n0(d.tenders)} tenders · {n0(d.notices)} notices · {d.countries} countries · published up to {fmtDate(d.last_published)}
        </p>
      </section>
    </>
  );
}
