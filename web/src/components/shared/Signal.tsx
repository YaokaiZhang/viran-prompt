import type { SignalKey } from "@/data/sim";
import { SIGNAL_TIP } from "@/data/sim";

/** Signal glyphs drawn as tiny SVGs (never emoji): CLIFF ⌐, LOANS €, CAP ◔, ELECTION ☐, COPY ⁂. */
export function SignalIcon({ k, size = 12, className = "" }: { k: SignalKey; size?: number; className?: string }) {
  const common = { fill: "none", stroke: "currentColor", strokeWidth: 1.3, strokeLinecap: "square" as const };
  return (
    <svg width={size} height={size} viewBox="0 0 12 12" aria-hidden="true" className={`shrink-0 ${className}`}>
      {k === "CLIFF" && <path d="M1 3.5H6.5V9.5H11" {...common} />}
      {k === "LOANS" && (
        <g {...common}>
          <path d="M9.6 3.2A3.6 3.6 0 1 0 9.6 8.8" />
          <path d="M1.6 5.2H7M1.6 7H7" />
        </g>
      )}
      {k === "CAP" && (
        <g>
          <circle cx="6" cy="6" r="4.6" {...common} />
          <path d="M6 6V1.4A4.6 4.6 0 0 1 10.6 6Z" fill="currentColor" />
        </g>
      )}
      {k === "ELECTION" && (
        <g {...common}>
          <rect x="1.5" y="4" width="9" height="6.5" />
          <path d="M4 4H8" />
          <path d="M5 1.2H7V5" strokeWidth="1.1" />
        </g>
      )}
      {k === "COPY" && (
        <g fill="currentColor">
          <circle cx="6" cy="2.6" r="1.6" />
          <circle cx="2.6" cy="9" r="1.6" />
          <circle cx="9.4" cy="9" r="1.6" />
        </g>
      )}
    </svg>
  );
}

/** Up/stop glyphs drawn as the same 1.5px icons (stat strip, headers). */
export function FlowIcon({ kind, className = "" }: { kind: "down" | "stop"; className?: string }) {
  return (
    <svg viewBox="0 0 12 12" aria-hidden="true" className={`inline-block h-[0.55em] w-[0.55em] align-[0.32em] ${className}`}>
      {kind === "down"
        ? <path d="M6 1V10.5M2 6.5L6 10.5L10 6.5" fill="none" stroke="currentColor" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
        : <g fill="none" stroke="currentColor" strokeWidth="1.5" vectorEffect="non-scaling-stroke"><circle cx="6" cy="6" r="5" /><path d="M2.6 9.4L9.4 2.6" /></g>}
    </svg>
  );
}

const LABEL: Record<SignalKey, string> = { CLIFF: "Cliff", LOANS: "Loans", CAP: "Cap", ELECTION: "Election", COPY: "Copy" };

/** 20px tag: glyph + label, 1px border. Hover shows what the signal means. */
export function SignalTag({ k, tone = "ink" }: { k: SignalKey; tone?: "ink" | "stop" }) {
  return (
    <span className={`group/tag t-meta relative inline-flex h-5 items-center gap-1.5 border px-1.5 whitespace-nowrap ${tone === "stop" ? "border-stop/50 text-stop" : "border-line text-ink-2"}`}>
      <SignalIcon k={k} size={10} />
      {LABEL[k]}
      <span role="tooltip" className="pointer-events-none absolute top-full left-0 z-50 mt-2 w-[240px] border border-ink bg-wash px-2 py-1.5 font-[family-name:var(--font-mono)] text-[12px] leading-snug tracking-normal whitespace-normal text-ink normal-case opacity-0 transition-opacity duration-[120ms] group-hover/tag:opacity-100">
        {SIGNAL_TIP[k]}
      </span>
    </span>
  );
}

export function SignalTags({ ks, tone }: { ks: SignalKey[]; tone?: "ink" | "stop" }) {
  return (
    <span className="inline-flex flex-nowrap items-center gap-1">
      <SignalTag k={ks[0]} tone={tone} />
      {ks.length > 1 && <span className="t-meta text-ink-2" title={ks.slice(1).join(", ")}>+{ks.length - 1}</span>}
    </span>
  );
}

export function SignalChip({ k, label, active, onClick }: { k?: SignalKey; label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      title={k ? SIGNAL_TIP[k] : undefined}
      data-ink={active ? "" : undefined}
      className={`tap t-label inline-flex h-7 shrink-0 items-center gap-1.5 border border-ink px-2.5 transition-colors duration-[120ms] ${active ? "bg-ink text-paper" : "bg-paper text-ink hover:bg-wash"}`}
    >
      {k && <SignalIcon k={k} size={11} />}
      {label}
    </button>
  );
}
