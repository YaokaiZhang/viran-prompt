"use client";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode, type SVGProps } from "react";

/**
 * 800x480 SVG stage for story visuals. It measures its rendered scale and exposes `k`
 * so labels stay readable (>= ~8px) when the stage shrinks on phones.
 */
const KCtx = createContext(1);
export const useK = () => useContext(KCtx);

export const C = {
  ink: "#0A0A0A", ink2: "#3A3A3A", mute: "#8A8A8A", ghost: "#C9C9C9", line: "#E4E4E4", wash: "#F5F5F3",
  flow: "#0E8A57", flowB: "#1DBF73", flowW: "#E6F6EE", stop: "#D23A1E", stopW: "#FBE9E5",
};

export function Stage({ label, children, vb = "0 0 800 480" }: { label: string; children: ReactNode; vb?: string }) {
  const ref = useRef<SVGSVGElement>(null);
  const [k, setK] = useState(1);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const [, , w, h] = vb.split(" ").map(Number);
    const ro = new ResizeObserver(([e]) => {
      const s = Math.min(e.contentRect.width / w, e.contentRect.height / h);
      setK(Math.min(1.45, Math.max(1, 0.92 / Math.max(s, 0.01))));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [vb]);
  return (
    <KCtx.Provider value={k}>
      <svg ref={ref} viewBox={vb} preserveAspectRatio="xMidYMid meet" className="nss absolute inset-0 h-full w-full overflow-visible" role="img" aria-label={label}>
        {children}
      </svg>
    </KCtx.Provider>
  );
}

/** t-meta in SVG. */
export function T({ children, size = 11, weight = 400, mono = true, track = true, ...rest }: SVGProps<SVGTextElement> & { size?: number; weight?: number; mono?: boolean; track?: boolean }) {
  const k = useK();
  return (
    <text
      fontFamily={mono ? "var(--font-mono)" : "var(--font-display)"}
      fontSize={size * k}
      fontWeight={weight}
      letterSpacing={track ? 1.2 * k : 0}
      fill={C.ink}
      {...rest}
    >
      {children}
    </text>
  );
}
