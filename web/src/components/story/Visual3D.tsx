"use client";
import { createRef, useMemo, type ReactNode, type RefObject } from "react";
import dynamic from "next/dynamic";
import { useReducedMotion, useWebGL } from "@/lib/hooks";
import type { SceneKey } from "@/components/three/ViewHost";
import { Jar } from "@/components/shared/Vessel";

function Placeholder() {
  return (
    <div className="pointer-events-none absolute inset-0 flex items-center justify-center" aria-hidden="true">
      <div className="w-[26%] max-w-[180px] opacity-60"><Jar fill={0.8} state="drawing" width={200} height={270} /></div>
    </div>
  );
}
const ViewHost = dynamic(() => import("@/components/three/ViewHost"), { ssr: false, loading: Placeholder });

export type Pin = { text: ReactNode; side?: "left" | "right" | "up" | "down"; tone?: "ink" | "flow" | "stop" | "mute"; phoneSide?: "left" | "right" | "up" | "down" };

/**
 * A chapter visual rendered in 3D through the shared story canvas, with up to 3 DOM pins that the
 * scene keeps attached to 3D points. Falls back to `fallback` (SVG) without WebGL or with reduced motion.
 */
export function Visual3D({ scene, active, t0, phone, pins, fallback, label }: { scene: SceneKey; active: boolean; t0: number; phone: boolean; pins: Pin[]; fallback: ReactNode; label: string }) {
  const gl = useWebGL();
  const reduced = useReducedMotion();
  const refs = useMemo(() => pins.map(() => createRef<HTMLDivElement>()), [pins.length]); // eslint-disable-line react-hooks/exhaustive-deps
  if (gl === null) return <Placeholder />;
  if (!gl || reduced) return <>{fallback}</>;
  return (
    <div className="absolute inset-0" role="img" aria-label={label}>
      <ViewHost scene={scene} active={active} t0={t0} phone={phone} pins={refs as RefObject<HTMLDivElement | null>[]} />
      {pins.map((p, i) => (
        <div key={i} ref={refs[i]} className="pin" data-side={(phone && p.phoneSide) || p.side || "right"} data-tone={p.tone || "ink"}>
          <i /><b /><span className="t-meta">{p.text}</span>
        </div>
      ))}
    </div>
  );
}
