import type { RuleKey } from "@/data/real";
import { RULE_SHORT, RULE_TIP } from "@/lib/real";

/** Rule glyphs, same 12px line style as the signal icons. */
export function RuleIcon({ k, size = 12, className = "" }: { k: RuleKey; size?: number; className?: string }) {
  const s = { fill: "none", stroke: "currentColor", strokeWidth: 1.3, strokeLinecap: "square" as const };
  return (
    <svg width={size} height={size} viewBox="0 0 12 12" aria-hidden="true" className={`shrink-0 ${className}`}>
      {k === "PIN" && <g {...s}><path d="M2.5 11V1.5" /><path d="M2.5 2H9.5L8 4.25L9.5 6.5H2.5" /></g>}
      {k === "RELAUNCH" && <g {...s}><path d="M9.8 4.2A4.2 4.2 0 1 0 10.2 7" /><path d="M10 1.4V4.4H7" /></g>}
      {k === "EXPIRY" && <g {...s}><path d="M2.5 1.5H9.5M2.5 10.5H9.5" /><path d="M3.5 1.5L8.5 10.5M8.5 1.5L3.5 10.5" /></g>}
      {k === "CADENCE" && <g {...s}><path d="M1.5 10.5H10.5" /><path d="M2.5 8V4M6 8V4M9.5 8V4" /></g>}
      {k === "NEIGHBOUR" && <g fill="currentColor"><circle cx="6" cy="2.6" r="1.6" /><circle cx="2.6" cy="9" r="1.6" /><circle cx="9.4" cy="9" r="1.6" /></g>}
    </svg>
  );
}

/** 20px tag: glyph + short label. Hover explains the rule. */
export function RuleTag({ k, align = "left" }: { k: RuleKey; align?: "left" | "right" }) {
  return (
    <span className="group/tag t-meta relative inline-flex h-5 items-center gap-1.5 border border-line px-1.5 whitespace-nowrap text-ink-2">
      <RuleIcon k={k} size={10} />
      {RULE_SHORT[k]}
      <span role="tooltip" className={`tip-in pointer-events-none absolute top-full z-50 mt-2 hidden w-[240px] border border-ink bg-wash px-2 py-1.5 font-[family-name:var(--font-mono)] text-[12px] leading-snug tracking-normal whitespace-normal text-ink normal-case group-hover/tag:block ${align === "right" ? "right-0" : "left-0"}`}>
        {RULE_TIP[k]}
      </span>
    </span>
  );
}

export function RuleTags({ ks }: { ks: RuleKey[] }) {
  if (!ks.length) return null;
  return (
    <span className="inline-flex flex-wrap items-center gap-x-1.5 gap-y-1">
      <RuleTag k={ks[0]} />
      {ks.length > 1 && <span className="t-meta whitespace-nowrap text-ink-2" title={`Also: ${ks.slice(1).map((k) => RULE_SHORT[k]).join(", ")}`}>{ks.length === 2 ? "+1 more reason" : `+${ks.length - 1} more`}</span>}
    </span>
  );
}

export function RuleChip({ k, label, active, onClick }: { k?: RuleKey; label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      title={k ? RULE_TIP[k] : undefined}
      data-ink={active ? "" : undefined}
      className={`tap t-label inline-flex h-7 shrink-0 items-center gap-1.5 border border-ink px-2.5 transition-colors duration-[120ms] ${active ? "bg-ink text-paper" : "bg-paper text-ink hover:bg-wash"}`}
    >
      {k && <RuleIcon k={k} size={11} />}
      {label}
    </button>
  );
}
