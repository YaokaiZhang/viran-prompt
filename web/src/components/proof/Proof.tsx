"use client";
import { useMemo, useState, type ReactNode } from "react";
import { PageHeader } from "@/components/app/AppShell";
import { Term } from "@/components/shared/Term";
import type backtestJson from "@/data/backtest.json";
import { REAL_META } from "@/data/real";
import { COVERAGE, type CoverageProtocol, type CoverageUniverseKey } from "@/data/coverage";
import { isFound, MODEL, MODEL_IS_FIXTURE, modelRow, rulesRow, type MethodScore, type Num, type PrPoint, type Tier } from "@/data/model";

type Backtest = typeof backtestJson;
const M = MODEL;
const DASH = "—";
const pct = (v: Num | undefined) => (v == null ? DASH : `${Math.round(v * 100)}%`);
const pct1 = (v: Num | undefined) => (v == null ? DASH : `${(v * 100).toFixed(1)}%`);
const dec2 = (v: Num | undefined) => (v == null ? DASH : v.toFixed(2));
const n0 = (v: Num | undefined) => (v == null ? DASH : Math.round(v).toLocaleString("en-US"));
const of20 = (v: Num | undefined) => (v == null ? null : Math.round(v * 20));
const TIER_NAME: Record<Tier["key"], string> = { likely: "Likely", watch: "Watch" };

const T_AP = "Average precision: how well the whole ranking puts real calls first, from 0 to 1. Picking pairs at random scores the share of pairs that publish (the base rate).";
const T_TOP20 = "Of the 20 buyer + category pairs ranked highest each month, the share that published a call that month.";
const T_BRIER = "Brier skill: how much more accurate its % chances are than always saying the base rate. 0 = no better, 1 = perfect, below 0 = worse.";
const T_PAIR = "A buyer and a category (the first 2 digits of the EU product code, e.g. 45 = construction works).";

/* ---------------- small parts ---------------- */
function Badge({ children, tone = "flow" }: { children: ReactNode; tone?: "flow" | "ink" }) {
  return <span className={`t-meta inline-flex h-6 items-center border px-2 ${tone === "flow" ? "border-flow text-flow" : "border-ink text-ink"}`}>{children}</span>;
}

function Bar({ label, v, max = 1, strong, fmt = pct }: { label: string; v: Num; max?: number; strong?: boolean; fmt?: (v: Num) => string }) {
  return (
    <div className="grid grid-cols-[120px_1fr_48px] items-center gap-2">
      <span className={`t-meta truncate ${strong ? "text-ink" : "text-ink-2"}`} title={label}>{label}</span>
      <span className="relative block h-3.5">
        {v == null
          ? <span className="absolute inset-0 border border-dashed border-ghost" title="Not measured" />
          : <span className={`absolute inset-y-0 left-0 ${strong ? "bg-ink" : "bg-ghost"}`} style={{ width: `${Math.min(100, (v / max) * 100)}%`, minWidth: 2 }} />}
      </span>
      <span className="mono text-right text-[13px]">{fmt(v)}</span>
    </div>
  );
}

function Fig({ q, big, sub, children }: { q: ReactNode; big: ReactNode; sub: ReactNode; children?: ReactNode }) {
  return (
    <article className="flex flex-col gap-3 border-t-2 border-flow pt-4">
      <h3 className="t-label text-ink-2">{q}</h3>
      <p className="t-fig text-flow">{big}<span className="mt-1.5 block text-[15px] font-normal tracking-normal text-ink-2 normal-case">{sub}</span></p>
      {children && <div className="mt-auto flex flex-col gap-1.5 pt-1">{children}</div>}
    </article>
  );
}

function MethodTable({ rows, caption }: { rows: MethodScore[]; caption: string }) {
  const best = modelRow(rows)?.key;
  const cols: { k: keyof MethodScore; h: ReactNode; f: (v: Num) => string }[] = [
    { k: "ap", h: <Term k={T_AP}>AP</Term>, f: dec2 },
    { k: "p_at_20", h: <Term k={T_TOP20}>Top 20</Term>, f: pct },
    { k: "p_at_100", h: "Top 100", f: pct },
    { k: "p_at_500", h: "Top 500", f: pct },
    { k: "recall_at_2000", h: "Calls caught · 2,000 flags", f: pct },
    { k: "brier_skill", h: <Term k={T_BRIER} align="right">Brier skill</Term>, f: dec2 },
  ];
  // hide columns nobody measured
  const shown = cols.filter((c) => rows.some((r) => r[c.k] != null));
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[520px]">
        <caption className="t-meta pb-2 text-left text-ink-2">{caption}</caption>
        <thead>
          <tr className="t-meta border-b border-ink text-ink-2">
            <th className="py-2 text-left font-normal">Method</th>
            {shown.map((c) => <th key={c.k} className="py-2 text-right font-normal">{c.h}</th>)}
          </tr>
        </thead>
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

/* ---------------- trade-off: precision and recall by threshold ---------------- */
const W = 640, H = 300, PL = 44, PR = 16, PT = 18, PB = 40;

/** The pipeline may write curve counts as totals over all scored months; the tiers carry per-month flags, so rescale to match. */
function perMonthFactor(curve: PrPoint[], tiers: Tier[]) {
  for (const t of tiers) {
    const p = curve.find((c) => Math.abs(c.threshold - t.threshold) < 1e-6);
    if (p?.flags != null && t.flags_per_month) {
      const r = p.flags / t.flags_per_month;
      return r > 1.5 ? r : 1;
    }
  }
  return 1;
}

function TradeOff() {
  const curve = useMemo(() => [...M.pr_curve].sort((a, b) => a.threshold - b.threshold), []);
  const tiers = M.tiers;
  const likely = tiers.find((t) => t.key === "likely");
  const start = Math.max(0, likely ? curve.findIndex((c) => Math.abs(c.threshold - likely.threshold) < 1e-6) : 0);
  const [i, setI] = useState(start);
  const k = perMonthFactor(curve, tiers);
  if (!curve.length) return <p className="t-body text-ink-2">The precision–recall table is not in yet.</p>;
  const pt = curve[Math.min(i, curve.length - 1)];
  const tMax = Math.max(0.1, Math.ceil(Math.max(...curve.map((c) => c.threshold), ...tiers.map((t) => t.threshold)) * 10) / 10);
  const x = (t: number) => PL + (t / tMax) * (W - PL - PR);
  const y = (v: number) => PT + (1 - v) * (H - PT - PB);
  const path = (key: "precision" | "recall") =>
    curve.filter((c) => c[key] != null).map((c, j) => `${j ? "L" : "M"}${x(c.threshold).toFixed(1)} ${y(c[key]!).toFixed(1)}`).join(" ");
  const per = (v: Num) => (v == null ? null : v / k);
  const flags = per(pt.flags), fp = per(pt.fp), fn = per(pt.fn);
  const hits = flags != null && fp != null ? flags - fp : null;
  const total = hits != null && fn != null ? hits + fn + (fp ?? 0) : null;
  const ticks = Array.from({ length: Math.round(tMax * 10) + 1 }, (_, j) => j / 10).filter((t) => tMax <= 0.5 || Math.round(t * 10) % 2 === 0);
  return (
    <div className="grid gap-8 lg:grid-cols-12 lg:gap-6">
      <figure className="lg:col-span-7">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img"
          aria-label={`Precision and recall at each threshold. ${tiers.map((t) => `${TIER_NAME[t.key]} tier at ${t.threshold}: ${pct(t.precision)} of flags come true, ${pct(t.recall)} of calls caught.`).join(" ")}`}>
          {[0, 0.25, 0.5, 0.75, 1].map((v) => (
            <g key={v}>
              <line x1={PL} x2={W - PR} y1={y(v)} y2={y(v)} stroke={v === 0 ? "#0A0A0A" : "#E4E4E4"} strokeWidth={1} />
              <text x={PL - 8} y={y(v) + 4} textAnchor="end" fontFamily="var(--font-mono)" fontSize={11} fill="#8A8A8A">{v * 100}%</text>
            </g>
          ))}
          {ticks.map((t) => <text key={t} x={x(t)} y={H - PB + 18} textAnchor="middle" fontFamily="var(--font-mono)" fontSize={11} fill="#8A8A8A">{t.toFixed(1)}</text>)}
          <text x={W - PR} y={H - 4} textAnchor="end" fontFamily="var(--font-mono)" fontSize={10.5} letterSpacing={1} fill="#3A3A3A">FLAG WHEN CHANCE ≥ →</text>
          {tiers.map((t) => (
            <g key={t.key}>
              <line x1={x(t.threshold)} x2={x(t.threshold)} y1={PT} y2={H - PB} stroke={t.key === "likely" ? "#0E8A57" : "#8A8A8A"} strokeWidth={1} strokeDasharray="4 3" />
              <text x={x(t.threshold) + (x(t.threshold) > W - PR - 60 ? -5 : 5)} y={PT + 10} textAnchor={x(t.threshold) > W - PR - 60 ? "end" : "start"} fontFamily="var(--font-mono)" fontSize={10.5} letterSpacing={1} fill={t.key === "likely" ? "#0E8A57" : "#3A3A3A"}>{TIER_NAME[t.key].toUpperCase()}</text>
            </g>
          ))}
          <path d={path("recall")} fill="none" stroke="#C9C9C9" strokeWidth={2.5} />
          <path d={path("precision")} fill="none" stroke="#0A0A0A" strokeWidth={2.5} />
          {curve.map((c) => (
            <g key={c.threshold}>
              {c.recall != null && <circle cx={x(c.threshold)} cy={y(c.recall)} r={curve.length > 12 ? 0 : 3} fill="#C9C9C9" />}
              {c.precision != null && <circle cx={x(c.threshold)} cy={y(c.precision)} r={curve.length > 12 ? 0 : 3} fill="#0A0A0A" />}
            </g>
          ))}
          <line x1={x(pt.threshold)} x2={x(pt.threshold)} y1={PT} y2={H - PB} stroke="#1DBF73" strokeWidth={2} />
          {pt.precision != null && <circle cx={x(pt.threshold)} cy={y(pt.precision)} r={5} fill="#fff" stroke="#0A0A0A" strokeWidth={2} />}
          {pt.recall != null && <circle cx={x(pt.threshold)} cy={y(pt.recall)} r={5} fill="#fff" stroke="#8A8A8A" strokeWidth={2} />}
        </svg>
        <figcaption className="t-meta mt-3 flex flex-wrap gap-x-5 gap-y-1 text-ink-2">
          <span className="inline-flex items-center gap-2"><span className="inline-block h-[3px] w-4 bg-ink" />Flags that came true (precision)</span>
          <span className="inline-flex items-center gap-2"><span className="inline-block h-[3px] w-4 bg-ghost" />Calls caught (recall)</span>
        </figcaption>
      </figure>
      <div className="flex flex-col gap-5 lg:col-span-5">
        <label className="flex flex-col gap-3">
          <span className="t-label text-ink-2">Flag a pair when its chance is at least <span className="mono text-ink">{pt.threshold.toFixed(2)}</span></span>
          <input type="range" min={0} max={curve.length - 1} step={1} value={Math.min(i, curve.length - 1)} onChange={(e) => setI(Number(e.target.value))}
            aria-valuetext={`Threshold ${pt.threshold.toFixed(2)}: ${pct(pt.precision)} of flags come true, ${pct(pt.recall)} of calls caught`}
            className="h-11 w-full cursor-pointer accent-[#0A0A0A]" />
          <span className="t-meta flex justify-between text-mute"><span>More flags</span><span>Fewer, surer flags</span></span>
        </label>
        <dl className="grid grid-cols-2 border-t border-ink">
          <div className="border-b border-line py-3 pr-3"><dt className="t-meta text-ink-2">Flags that came true</dt><dd className="t-fig mt-1">{pct(pt.precision)}</dd></div>
          <div className="border-b border-l border-line py-3 pl-3"><dt className="t-meta text-ink-2">Calls caught</dt><dd className="t-fig mt-1 text-ink-2">{pct(pt.recall)}</dd></div>
          <div className="border-b border-line py-3 pr-3"><dt className="t-meta text-ink-2">False alarms / month</dt><dd className="mono mt-1 text-[18px]">{n0(fp)}</dd></div>
          <div className="border-b border-l border-line py-3 pl-3"><dt className="t-meta text-ink-2">Missed calls / month</dt><dd className="mono mt-1 text-[18px]">{n0(fn)}</dd></div>
        </dl>
        {total != null && hits != null && fp != null && fn != null && total > 0 ? (
          <div>
            <div className="flex h-4 w-full" role="img" aria-label={`Per month: ${n0(hits)} calls caught, ${n0(fp)} false alarms, ${n0(fn)} calls missed`}>
              <span className="bg-flow" style={{ width: `${(hits / total) * 100}%` }} />
              <span className="bg-ghost" style={{ width: `${(fp / total) * 100}%` }} />
              <span className="border border-dashed border-stop" style={{ width: `${(fn / total) * 100}%` }} />
            </div>
            <p className="t-meta mt-2 flex flex-wrap gap-x-4 gap-y-1 text-ink-2">
              <span className="inline-flex items-center gap-2"><span className="inline-block size-3 bg-flow" />Caught {n0(hits)}</span>
              <span className="inline-flex items-center gap-2"><span className="inline-block size-3 bg-ghost" />False alarm {n0(fp)}</span>
              <span className="inline-flex items-center gap-2"><span className="inline-block size-3 border border-dashed border-stop" />Missed {n0(fn)}</span>
            </p>
          </div>
        ) : (
          <p className="text-[14px] leading-snug text-ink-2">Counts per month are not in yet; only the shares are measured.</p>
        )}
        <ul className="flex flex-col gap-2 text-[14px] leading-snug text-ink-2">
          {tiers.map((t) => (
            <li key={t.key}><span className="t-label text-ink">{TIER_NAME[t.key]}</span> · chance ≥ <span className="mono">{t.threshold}</span>: {pct(t.precision)} of flags came true, {pct(t.recall)} of calls caught{t.flags_per_month != null && <>, about {n0(t.flags_per_month)} flags a month</>}.</li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/* ---------------- calibration ---------------- */
function Calibration() {
  const bins = M.calibration.filter((b) => b.predicted != null && b.observed != null);
  const S = 280, P = 36;
  const s = (v: number) => P + v * (S - P - 8);
  const ys = (v: number) => S - P - v * (S - P - 8) + 8;
  const nMax = Math.max(1, ...bins.map((b) => b.n ?? 1));
  if (!bins.length) {
    return (
      <div className="flex aspect-square w-full max-w-[320px] items-center justify-center border border-dashed border-ghost" style={{ backgroundImage: "repeating-linear-gradient(135deg, #E4E4E4 0 1px, transparent 1px 7px)" }}>
        <p className="t-meta bg-paper px-2 text-ink-2">Calibration table not in yet</p>
      </div>
    );
  }
  return (
    <svg viewBox={`0 0 ${S} ${S}`} className="w-full max-w-[360px]" role="img"
      aria-label={`Predicted chance vs share that came true: ${bins.map((b) => `${pct(b.predicted)} predicted, ${pct(b.observed)} came true`).join("; ")}`}>
      {[0, 0.5, 1].map((v) => (
        <g key={v}>
          <line x1={s(0)} x2={s(1)} y1={ys(v)} y2={ys(v)} stroke={v === 0 ? "#0A0A0A" : "#E4E4E4"} />
          <line x1={s(v)} x2={s(v)} y1={ys(0)} y2={ys(1)} stroke={v === 0 ? "#0A0A0A" : "#E4E4E4"} />
          <text x={s(0) - 6} y={ys(v) + 4} textAnchor="end" fontFamily="var(--font-mono)" fontSize={10} fill="#8A8A8A">{v * 100}%</text>
          <text x={s(v)} y={ys(0) + 16} textAnchor="middle" fontFamily="var(--font-mono)" fontSize={10} fill="#8A8A8A">{v * 100}%</text>
        </g>
      ))}
      <line x1={s(0)} y1={ys(0)} x2={s(1)} y2={ys(1)} stroke="#8A8A8A" strokeDasharray="4 3" />
      <text x={s(0.98)} y={ys(0.98) + 16} textAnchor="end" fontFamily="var(--font-mono)" fontSize={9.5} letterSpacing={1} fill="#8A8A8A">PERFECT</text>
      <polyline points={bins.map((b) => `${s(b.predicted!).toFixed(1)},${ys(b.observed!).toFixed(1)}`).join(" ")} fill="none" stroke="#0A0A0A" strokeWidth={1.5} />
      {bins.map((b) => <circle key={b.lo} cx={s(b.predicted!)} cy={ys(b.observed!)} r={2.5 + 4 * Math.sqrt((b.n ?? 1) / nMax)} fill="#0E8A57" fillOpacity={0.85} stroke="#fff" />)}
    </svg>
  );
}

/* ---------------- features ---------------- */
function Features() {
  const top = [...M.features].sort((a, b) => Math.abs(b.coef) - Math.abs(a.coef)).slice(0, 8);
  if (!top.length) return null;
  const max = Math.max(...top.map((f) => Math.abs(f.coef)));
  return (
    <div>
      <h3 className="t-label mb-3 text-ink-2">What weighs most ({M.features.length} inputs)</h3>
      <ul className="flex flex-col gap-1.5">
        {top.map((f) => (
          <li key={f.key} className="grid grid-cols-[1fr_120px_48px] items-center gap-2">
            <span className="truncate text-[14px]" title={f.label}>{f.label}</span>
            <span className="relative block h-3">
              <span className="absolute inset-y-0 left-1/2 w-px bg-ink" />
              <span className={`absolute inset-y-0 ${f.coef >= 0 ? "left-1/2 bg-flow" : "right-1/2 bg-ghost"}`} style={{ width: `${(Math.abs(f.coef) / max) * 50}%` }} />
            </span>
            <span className="mono text-right text-[12px] text-ink-2">{f.coef >= 0 ? "+" : ""}{f.coef.toFixed(2)}</span>
          </li>
        ))}
      </ul>
      <p className="t-meta mt-2 text-mute">Green raises the chance, grey lowers it · weights on standardised inputs</p>
    </div>
  );
}

/* ---------------- coverage: full universe (headline) vs calls our sources could have hinted at ---------------- */
const T_AP_ALL = "Average precision where calls from pairs outside the ranked list count as never found. It drops when such calls are counted, and rises when calls with no data are set aside.";
const COV_COLS: { k: CoverageUniverseKey; h: string; sub: string }[] = [
  { k: "full", h: "All calls", sub: "headline" },
  { k: "strict", h: "Pair seen before", sub: "buyer + category had a notice" },
  { k: "loose", h: "Buyer seen before", sub: "any earlier notice" },
];

function CoverageTable({ p, caption }: { p: CoverageProtocol; caption: string }) {
  const u = p.universes;
  const tier = (k: CoverageUniverseKey, t: Tier["key"]) => u[k].tiers.find((x) => x.key === t);
  const rows: { h: ReactNode; f: (k: CoverageUniverseKey) => string; moves?: boolean }[] = [
    { h: "Calls with earlier data", f: (k) => pct(u[k].share_covered), moves: true },
    { h: <Term k={T_AP}>AP over ranked pairs</Term>, f: (k) => dec2(u[k].ap) },
    { h: "Top 100 that came true", f: (k) => pct(u[k].p_at_100) },
    { h: "Top 500 that came true", f: (k) => pct(u[k].p_at_500) },
    { h: <>“Likely” flags that came true</>, f: (k) => pct(tier(k, "likely")?.precision) },
    { h: <>“Watch” flags that came true</>, f: (k) => pct(tier(k, "watch")?.precision) },
    { h: <>Calls caught · “likely”</>, f: (k) => pct(tier(k, "likely")?.recall), moves: true },
    { h: <>Calls caught · “watch”</>, f: (k) => pct(tier(k, "watch")?.recall), moves: true },
    { h: "Calls caught · 2,000 flags", f: (k) => pct(u[k].recall_at_2000), moves: true },
    { h: <Term k={T_AP_ALL}>AP counting every call</Term>, f: (k) => dec2(u[k].ap_all_positives), moves: true },
  ];
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[520px]">
        <caption className="t-meta pb-2 text-left text-ink-2">{caption}</caption>
        <thead>
          <tr className="t-meta border-b border-ink text-ink-2">
            <th className="py-2 text-left font-normal">Measure</th>
            {COV_COLS.map((c) => (
              <th key={c.k} className="py-2 pl-3 text-right align-bottom font-normal">
                <span className={c.k === "full" ? "text-ink" : undefined}>{c.h}</span>
                <span className="block text-[11px] normal-case tracking-normal text-mute">{c.sub}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-b border-line">
              <td className={`py-2 text-[14px] ${r.moves ? "" : "text-ink-2"}`}>{r.h}</td>
              {COV_COLS.map((c) => (
                <td key={c.k} className={`mono py-2 pl-3 text-right text-[13px] ${c.k === "full" ? "font-medium text-ink" : "text-ink-2"}`}>{r.f(c.k)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function WhereWeHaveData() {
  const a = COVERAGE.protocols.archive, t = COVERAGE.protocols.ted2026;
  const s = a.universes.strict, f = a.universes.full;
  const range = (c: string[]) => (c.length ? `${c[0]} – ${c[c.length - 1]}` : "");
  return (
    <section aria-labelledby="cov-title" className="border-t border-ink">
      <div className="page py-8 md:py-10">
        <div className="mb-6 grid gap-4 lg:grid-cols-12 lg:gap-6">
          <div className="flex flex-col gap-2 lg:col-span-7">
            <h2 id="cov-title" className="t-display-sm">Where we have data</h2>
            <p className="t-lead max-w-[60ch] text-ink-2">
              Some calls come from a buyer + category that none of our sources had seen before the cut-off, so no method using our data could have flagged them. We show both: the headline counts them as misses; the side columns set them aside to show how much of the gap is missing data, not a weak method.
            </p>
          </div>
          <dl className="grid grid-cols-2 self-end border-t border-ink lg:col-span-5">
            <div className="border-b border-line py-3 pr-3"><dt className="t-meta text-ink-2">Archive calls with data</dt><dd className="t-fig mt-1">{pct(s.share_covered)}</dd></div>
            <div className="border-b border-l border-line py-3 pl-3"><dt className="t-meta text-ink-2">Calls caught · 2,000 flags</dt><dd className="mono mt-1 text-[18px]">{pct(f.recall_at_2000)} <span className="text-ink-2">→ {pct(s.recall_at_2000)}</span></dd></div>
          </dl>
        </div>
        <div className="grid gap-10 lg:grid-cols-2 lg:gap-12">
          <CoverageTable p={a} caption={`Archive years · cut-offs ${range(a.cutoffs)}`} />
          {t && <CoverageTable p={t} caption={`2026 check · cut-offs ${range(t.cutoffs)}`} />}
        </div>
        <ul className="mt-6 flex max-w-[90ch] flex-col gap-2 text-[14px] leading-snug text-ink-2">
          <li>Precision does not move: Drawdown only ever ranks pairs with a notice in the last 5 years, so every flag is already in the covered set. Setting uncovered calls aside only shrinks the number of calls it could have caught, so recall rises. Only the rows on calls with data, calls caught and AP counting every call can differ; the rest are identical by construction.</li>
          <li>{COVERAGE.limits}</li>
        </ul>
      </div>
    </section>
  );
}

/* ---------------- page ---------------- */
/** /proof — the measured model (src/data/model.json), what each data source adds, and the ideas we tested. */
export function ProofView({ backtest }: { backtest: Backtest }) {
  const arch = M.methods.archive, t26 = M.methods.ted2026;
  const mA = modelRow(arch), rA = rulesRow(arch), m26 = modelRow(t26), r26 = rulesRow(t26);
  const likely = M.tiers.find((t) => t.key === "likely");
  const pa = M.protocol.archive, p26 = M.protocol.ted2026;
  const cov = M.dataset_labels?.coverage_share ?? null;
  const tested = M.tested_sources;
  const found = tested.filter((t) => isFound(t.verdict)).length;
  const d = REAL_META.dataset;
  const range = (c: string[]) => (c.length ? (c.length === 1 ? c[0] : `${c[0]} – ${c[c.length - 1]}`) : null);
  return (
    <>
      <PageHeader
        kicker="Proof · Tested on years it had not seen"
        title="Proof"
        right={
          <div className="max-w-[50ch] md:text-right">
            {MODEL_IS_FIXTURE ? <Badge tone="ink">Preliminary · review numbers</Badge> : <Badge>Measured</Badge>}
            <p className="t-body mt-3 text-ink-2">
              Each month Drawdown gives every <Term k={T_PAIR}>buyer + category</Term> pair a chance of publishing a call that month. We tested it walk-forward on the EU journal&apos;s archive, then on 2026.
              {M.trained_through && <> Trained on notices up to {M.trained_through}.</>}
            </p>
          </div>
        }
      />

      {/* 1 · headline */}
      <section aria-labelledby="head-title" className="border-t border-ink">
        <div className="page py-8 md:py-10">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
            <h2 id="head-title" className="t-display-sm">How well it predicts</h2>
            <p className="t-meta text-ink-2">Compared with our earlier hand-written rules{arch.length > 2 && " and simple baselines"}</p>
          </div>
          <div className="grid gap-x-8 gap-y-10 md:grid-cols-2 xl:grid-cols-4">
            <Fig q={<>Top 20 each month · archive</>} big={mA?.p_at_20 != null ? <>{of20(mA.p_at_20)} of 20</> : DASH}
              sub={<>came true{rA?.p_at_20 != null && <>, vs {of20(rA.p_at_20)} of 20 for the rules</>}</>}>
              <Bar label={mA?.label ?? "Model"} v={mA?.p_at_20 ?? null} strong />
              {rA && <Bar label={rA.label} v={rA.p_at_20} />}
            </Fig>
            <Fig q={<>Top 20 each month · 2026 check</>} big={m26?.p_at_20 != null ? <>{of20(m26.p_at_20)} of 20</> : DASH}
              sub={<>came true, scored on complete EU journal records{r26?.p_at_20 != null && <>; rules {of20(r26.p_at_20)} of 20</>}</>}>
              <Bar label={m26?.label ?? "Model"} v={m26?.p_at_20 ?? null} strong />
              {r26 && <Bar label={r26.label} v={r26.p_at_20} />}
            </Fig>
            <Fig q={<>Whole ranking · <Term k={T_AP}>AP</Term></>} big={dec2(mA?.ap)}
              sub={<>archive years{rA?.ap != null && <>, vs {dec2(rA.ap)} for the rules</>}{pa.base_rate != null && <>; random {dec2(pa.base_rate)}</>}{m26?.ap != null && <>. 2026: {dec2(m26.ap)}</>}</>}>
              <Bar label={mA?.label ?? "Model"} v={mA?.ap ?? null} fmt={dec2} strong />
              {rA && <Bar label={rA.label} v={rA.ap} fmt={dec2} />}
              {pa.base_rate != null && <Bar label="Random pick" v={pa.base_rate} fmt={dec2} />}
            </Fig>
            <Fig q={<>“Likely” alerts · chance ≥ {likely?.threshold ?? DASH}</>} big={pct(likely?.precision)}
              sub={<>came true, but they catch only {pct(likely?.recall)} of all calls</>}>
              <p className="text-[14px] leading-snug text-ink-2">Most calls stay hard to see in advance. Lower the bar on the chart below to catch more, at the price of more false alarms.</p>
            </Fig>
          </div>
          <div className="mt-12 grid gap-10 lg:grid-cols-2 lg:gap-12">
            <MethodTable rows={arch} caption={`Archive years, walk-forward${range(pa.cutoffs) ? ` · cut-offs ${range(pa.cutoffs)}` : ""}`} />
            {t26 && t26.length > 0
              ? <MethodTable rows={t26} caption={`2026 out-of-time check${p26?.buyers != null ? ` · ${n0(p26.buyers)} buyers` : ""}${range(p26?.cutoffs ?? []) ? ` · cut-offs ${range(p26!.cutoffs)}` : ""}`} />
              : <p className="t-body text-ink-2">The 2026 check is not in yet.</p>}
          </div>
        </div>
      </section>

      {/* 2 · trade-off */}
      <section aria-labelledby="trade-title" className="border-t border-ink">
        <div className="page py-8 md:py-10">
          <div className="mb-6 flex flex-col gap-2">
            <h2 id="trade-title" className="t-display-sm">False alarms vs misses</h2>
            <p className="t-lead max-w-[60ch] text-ink-2">Every alert list is a trade: flag more pairs and you catch more calls, but more flags come to nothing. Move the bar to see the cost.</p>
          </div>
          <TradeOff />
        </div>
      </section>

      {/* 2b · coverage diagnostic (never the headline) */}
      <WhereWeHaveData />

      {/* 3 · calibration */}
      <section aria-labelledby="cal-title" className="border-t border-ink">
        <div className="page grid gap-10 py-8 md:py-10 lg:grid-cols-12 lg:gap-6">
          <div className="flex flex-col gap-4 lg:col-span-5">
            <h2 id="cal-title" className="t-display-sm">Does 30% mean 30%?</h2>
            <p className="t-lead max-w-[44ch] text-ink-2">Group the pairs by the chance Drawdown gave them, then count how many really published. On the dashed line, the % is honest.</p>
            {(mA?.brier_skill != null || rA?.brier_skill != null) && (
              <p className="text-[15px] leading-snug"><Term k={T_BRIER}>Brier skill</Term>: {mA?.label ?? "model"} <span className="mono">{dec2(mA?.brier_skill)}</span>{rA && <>, {rA.label.toLowerCase()} <span className="mono">{dec2(rA.brier_skill)}</span></>}.</p>
            )}
            <div className="mt-2"><Features /></div>
          </div>
          <div className="flex flex-col gap-2 lg:col-span-6 lg:col-start-7">
            <p className="t-meta text-ink-2">Share that came true ↑ · chance given →</p>
            <Calibration />
          </div>
        </div>
      </section>

      {/* 4 · data sources */}
      <section aria-labelledby="src-title" className="border-t border-ink">
        <div className="page py-8 md:py-10">
          <h2 id="src-title" className="t-display-sm mb-8">Data sources</h2>
          <div className="grid gap-12 lg:grid-cols-2">
            <div className="flex flex-col gap-4">
              <div className="flex items-baseline justify-between gap-3 border-t-2 border-flow pt-4">
                <h3 className="t-h3">EU journal archive</h3>
                <span className="t-meta text-flow">The source that matters</span>
              </div>
              <p className="t-body text-ink-2">Every notice the dataset&apos;s buyers published in the EU&apos;s Tenders Electronic Daily, 2017–2025, from its open API. It gives each buyer&apos;s full history and tells us for sure whether a call came.</p>
              {M.ablation.length > 0 ? (
                <table className="w-full">
                  <caption className="t-meta pb-2 text-left text-ink-2">What each group of inputs adds · AP</caption>
                  <thead><tr className="t-meta border-b border-ink text-ink-2"><th className="py-2 text-left font-normal">Inputs</th><th className="py-2 text-right font-normal">All pairs</th><th className="py-2 text-right font-normal">Rare buyers</th></tr></thead>
                  <tbody>
                    {M.ablation.map((a) => (
                      <tr key={a.key} className="border-b border-line">
                        <td className="py-2 text-[14px]">{a.label}</td>
                        <td className="mono py-2 text-right text-[13px]">{dec2(a.ap)}</td>
                        <td className="mono py-2 text-right text-[13px] text-ink-2">{dec2(a.ap_sporadic)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : <p className="t-meta text-mute">Input-by-input comparison not in yet</p>}
              {M.segments.length > 0 && (
                <table className="mt-2 w-full">
                  <caption className="t-meta pb-2 text-left text-ink-2">By kind of pair</caption>
                  <thead><tr className="t-meta border-b border-ink text-ink-2"><th className="py-2 text-left font-normal">Pairs</th><th className="py-2 text-right font-normal">Publish rate</th><th className="py-2 text-right font-normal">AP</th><th className="py-2 text-right font-normal">Top 100</th></tr></thead>
                  <tbody>
                    {M.segments.map((s) => (
                      <tr key={s.key} className="border-b border-line">
                        <td className="py-2 text-[14px]">{s.label}</td>
                        <td className="mono py-2 text-right text-[13px] text-ink-2">{pct1(s.base_rate)}</td>
                        <td className="mono py-2 text-right text-[13px]">{dec2(s.ap)}</td>
                        <td className="mono py-2 text-right text-[13px]">{pct(s.p_at_100)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              {M.market && (M.market.wape_pair != null || M.market.wape_country != null) && (
                <p className="text-[14px] leading-snug text-ink-2">Volume forecasts, typical error (WAPE): per pair {pct(M.market.wape_pair)} · per country {pct(M.market.wape_country)}{M.market.wape_country_seasonal != null && <> · per country with seasons {pct(M.market.wape_country_seasonal)}</>}.</p>
              )}
            </div>
            <div className="flex flex-col gap-4">
              <div className="flex items-baseline justify-between gap-3 border-t-2 border-ink pt-4">
                <h3 className="t-h3">Viran&apos;s dataset</h3>
                <span className="t-meta text-ink-2">Notices and documents</span>
              </div>
              <p className="t-fig">{pct1(cov)}<span className="mt-1.5 block text-[15px] font-normal tracking-normal text-ink-2 normal-case">of its buyers&apos; calls in the archive are in the dataset</span></p>
              <h4 className="t-label mt-2">Why it can&apos;t measure precision on its own</h4>
              <p className="t-body text-ink-2">
                {M.dataset_labels?.note ?? ""} A buyer that looks new may be a regular, and a flag that came true may be scored as a false alarm. Precision measured on the dataset alone mostly measures the sample.
              </p>
              <p className="t-body text-ink-2">We still use it for what it is good at: tender documents, recent notices and the live alerts.</p>
              <p className="mt-2 border-t border-line pt-3 text-[13px] leading-snug text-ink-2">
                Withdrawn: our first test scored hand-written rules on the dataset alone ({backtest.rolling.first_cutoff} – {backtest.rolling.last_cutoff} cut-offs): {pct1(backtest.precision.drawdown)} of flags came true vs {pct1(backtest.precision.baseline)} for a repeat-buyer guess. Those numbers are a product of the sample, so we no longer quote them.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 5 · tested ideas */}
      <section aria-labelledby="ideas-title" className="border-t border-ink">
        <div className="page py-8 md:py-10">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
            <h2 id="ideas-title" className="t-display-sm">Ideas we tested</h2>
            <p className="t-meta text-ink-2">{found} of {tested.length} help predict when a known buyer + category calls next</p>
          </div>
          <ul className="border-t border-ink">
            {tested.map((t) => {
              const ok = isFound(t.verdict);
              return (
                <li key={t.key} className="grid gap-2 border-b border-line py-4 md:grid-cols-12 md:gap-6">
                  <span className="text-[16px] font-medium md:col-span-3">{t.label}</span>
                  <span className="md:col-span-2">
                    <span className={`t-meta inline-flex h-6 items-center border px-2 ${ok ? "border-flow text-flow" : "border-dashed border-ink-2 text-ink-2"}`} title={t.verdict}>{ok ? "✓ Found" : "✕ Not found"}</span>
                  </span>
                  <span className="text-[14px] leading-snug text-ink-2 md:col-span-7">{t.detail}</span>
                </li>
              );
            })}
          </ul>
          <p className="mt-4 max-w-[80ch] text-[14px] leading-snug text-ink-2">“Not found” is narrow: the idea did not improve our forecast of when a buyer + category pair publishes its next call. It says nothing yet about other uses of the same data, such as deal size or first-time buyers, which we are still studying.</p>
          {M.cold_start && !tested.some((t) => /cold|new/i.test(t.key)) && (
            <p className="mt-4 text-[14px] leading-snug text-ink-2">New buyers and new categories: {M.cold_start.verdict} {M.cold_start.p_at_500 != null && <>({pct1(M.cold_start.p_at_500)} of the top 500 came true.)</>}</p>
          )}
        </div>
      </section>

      {/* 6 · method */}
      <section aria-labelledby="method-title" className="border-t border-ink">
        <div className="page grid gap-10 py-8 md:grid-cols-2 md:py-10 lg:gap-12">
          <div className="flex flex-col gap-3">
            <h2 id="method-title" className="t-h3">How we tested</h2>
            <p className="t-body text-ink-2">{pa.note}</p>
            <dl className="grid grid-cols-2 gap-y-2 text-[14px] sm:grid-cols-4">
              {pa.scored_months != null && <div><dt className="t-meta text-ink-2">Months scored</dt><dd className="mono">{n0(pa.scored_months)}</dd></div>}
              {pa.pairs_per_month != null && <div><dt className="t-meta text-ink-2">Pairs a month</dt><dd className="mono">{n0(pa.pairs_per_month)}</dd></div>}
              {pa.base_rate != null && <div><dt className="t-meta text-ink-2">Publish rate</dt><dd className="mono">{pct1(pa.base_rate)}</dd></div>}
              {pa.sampled != null && pa.sampled !== false && <div><dt className="t-meta text-ink-2">Sampled</dt><dd className="mono">{String(pa.sampled)}</dd></div>}
            </dl>
            {p26 && <p className="t-body text-ink-2">{p26.note}{p26.ceiling != null && <> At most {pct(p26.ceiling)} of 2026 calls could be matched to a known pair.</>}</p>}
          </div>
          <div>
            <h2 className="t-label mb-3 text-ink-2">Read with care</h2>
            <ul className="flex flex-col gap-2 text-[14px] leading-snug text-ink-2">
              <li>A call counts as predicted when its buyer and its category (first 2 digits of the EU product code) match a flag for that month.</li>
              <li>“Top 20” is the 20 highest-ranked pairs each month{pa.pairs_per_month != null && <> out of about {n0(pa.pairs_per_month)}</>}; it shows the head of the list, not the whole list.</li>
              <li>{M._definition}</li>
              {M.generated && <li>Generated {M.generated}.</li>}
            </ul>
          </div>
        </div>
      </section>
      <section aria-label="Dataset" className="border-t border-ink">
        <p className="page t-meta py-8 text-ink">
          Viran&apos;s dataset: {d.tenders.toLocaleString("en-US")} tenders · {d.notices.toLocaleString("en-US")} notices · {d.countries} countries · EU journal archive 2017–2025 via the TED API
        </p>
      </section>
    </>
  );
}
