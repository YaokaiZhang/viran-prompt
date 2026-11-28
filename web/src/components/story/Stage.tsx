"use client";
import { createContext, useContext, type ReactNode, type SVGProps } from "react";

/**
 * Story visual stage. Desktop: 800x640 (matches the 7-column, 72svh cell).
 * Phone (< lg): a portrait 400x560 composition with larger type (>= ~14px rendered).
 */
export const PhoneCtx = createContext(false);
export const usePhone = () => useContext(PhoneCtx);

export const C = {
  ink: "#0A0A0A", ink2: "#3A3A3A", mute: "#8A8A8A", ghost: "#C9C9C9", line: "#E4E4E4", wash: "#F5F5F3",
  flow: "#0E8A57", flowB: "#1DBF73", flowW: "#E6F6EE", stop: "#D23A1E", stopW: "#FBE9E5",
};

export function Stage({ label, children }: { label: string; children: ReactNode }) {
  const phone = usePhone();
  return (
    <svg viewBox={phone ? "0 0 400 560" : "0 0 800 640"} preserveAspectRatio="xMidYMid meet" className="nss absolute inset-0 h-full w-full overflow-visible" role="img" aria-label={label}>
      {children}
    </svg>
  );
}

/** t-meta in SVG. `size` is the desktop size; phone scales it up (min 15 units). */
export function T({ children, size = 12, weight = 400, mono = true, track = true, ...rest }: SVGProps<SVGTextElement> & { size?: number; weight?: number; mono?: boolean; track?: boolean }) {
  const phone = usePhone();
  const fs = phone ? Math.max(15, size * 1.3) : size;
  return (
    <text
      fontFamily={mono ? "var(--font-mono)" : "var(--font-display)"}
      fontSize={fs}
      fontWeight={weight}
      letterSpacing={track ? (phone ? 0.8 : 1.3) : 0}
      fill={C.ink}
      {...rest}
    >
      {children}
    </text>
  );
}

/** Paper-backed label (for labels that sit over lines). */
export function Halo(props: SVGProps<SVGTextElement> & { size?: number; weight?: number }) {
  return <T stroke="#fff" strokeWidth={6} paintOrder="stroke" strokeLinejoin="round" {...props} />;
}
