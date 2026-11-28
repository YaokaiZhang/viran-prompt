"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { RealBadge, SimulatedBadge } from "@/components/shared/bits";
import { VesselGlyph } from "@/components/shared/Vessel";

const NAV = [
  { href: "/app", match: "/app", label: "Bid book", icon: "vessel" },
  { href: "/ledger", match: "/ledger", label: "Buyers", icon: "sheet" },
  { href: "/cliff", match: "/cliff", label: "EU deadline", icon: "edge" },
  { href: "/proof", match: "/proof", label: "Proof", icon: "seal" },
] as const;

function TabIcon({ k }: { k: (typeof NAV)[number]["icon"] }) {
  const s = { fill: "none", stroke: "currentColor", strokeWidth: 1.25 };
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
      {k === "vessel" && <g {...s}><path d="M7 3h6M5 6h10M4 9h12M5 12h10M7 15h6M9 18h2" /></g>}
      {k === "sheet" && <g {...s}><rect x="5" y="3" width="10" height="14" /><path d="M7.5 7h5M7.5 10h3.5M7.5 13h5" /></g>}
      {k === "edge" && <g {...s}><path d="M2 8h9v6h7" /></g>}
      {k === "seal" && <g {...s}><circle cx="10" cy="10" r="7" /><circle cx="10" cy="10" r="4.5" strokeDasharray="1.5 1.5" /></g>}
    </svg>
  );
}

/** App chrome (5.0): 56px top bar with the screen's single data label (real / simulated); phone gets a 4-tab bottom bar. */
export function AppShell({ children }: { children: ReactNode }) {
  const path = usePathname() ?? "";
  const [depth, setDepth] = useState(0.92);
  useEffect(() => {
    let raf = 0;
    const on = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const max = document.documentElement.scrollHeight - window.innerHeight;
        setDepth(max > 0 ? 0.92 * (1 - window.scrollY / max) : 0.92);
      });
    };
    window.addEventListener("scroll", on, { passive: true });
    on();
    return () => window.removeEventListener("scroll", on);
  }, [path]);

  return (
    <div className="min-h-svh pb-[72px] md:pb-0">
      <a href="#main" className="t-label sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-[60] focus:bg-paper focus:p-2">Skip to content</a>
      <header className="sticky top-0 z-40 border-b border-ink bg-paper">
        <div className="page flex h-14 items-center justify-between gap-6">
          <Link href="/" className="flex items-center gap-2" aria-label="Drawdown home">
            <VesselGlyph fill={depth} size={12} />
            <span className="t-label text-[14px]">Drawdown</span>
          </Link>
          <nav aria-label="Screens" className="hidden flex-1 items-center gap-8 md:flex">
            {NAV.map((n) => {
              const on = path.startsWith(n.match);
              return (
                <Link key={n.href} href={n.href} aria-current={on ? "page" : undefined} className="t-label relative flex h-14 items-center text-ink">
                  <span className={on ? "" : "text-ink-2 transition-colors hover:text-ink"}>{n.label}</span>
                  {on && <span className="absolute inset-x-0 bottom-[10px] h-[2px] bg-ink" />}
                </Link>
              );
            })}
          </nav>
          {path.startsWith("/cliff")
            ? <SimulatedBadge />
            : path === "/ledger/tallinn"
              ? <span className="t-meta inline-flex h-6 items-center border border-ink px-2 text-ink">Real case</span>
              : <RealBadge />}
        </div>
      </header>
      <main id="main">{children}</main>
      <nav aria-label="Screens" className="fixed inset-x-0 bottom-0 z-40 grid h-14 grid-cols-4 border-t border-ink bg-paper md:hidden">
        {NAV.map((n) => {
          const on = path.startsWith(n.match);
          return (
            <Link key={n.href} href={n.href} aria-current={on ? "page" : undefined} className={`flex flex-col items-center justify-center gap-0.5 ${on ? "text-ink" : "text-ink-2"}`}>
              <TabIcon k={n.icon} />
              <span className={`t-meta ${on ? "underline decoration-2 underline-offset-4" : ""}`}>{n.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}

/** Page header (5.0): kicker + title + one stat strip. */
export function PageHeader({ kicker, title, right }: { kicker: string; title: ReactNode; right?: ReactNode }) {
  return (
    <div className="page flex flex-col gap-6 pt-8 pb-6 md:flex-row md:items-end md:justify-between md:pt-12 md:pb-8">
      <div>
        <p className="t-meta text-ink-2">{kicker}</p>
        <h1 className="t-display mt-3">{title}</h1>
      </div>
      {right}
    </div>
  );
}
