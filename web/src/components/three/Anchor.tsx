"use client";
import { useRef, type RefObject } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";

const v = new THREE.Vector3();

/** Pins a DOM label (absolutely positioned in the same box as the view) to a 3D point. */
export function Anchor({ el, at, show = () => true }: { el?: RefObject<HTMLElement | null>; at: (out: THREE.Vector3) => THREE.Vector3; show?: () => boolean }) {
  const camera = useThree((s) => s.camera);
  const last = useRef("");
  useFrame(() => {
    const e = el?.current;
    if (!e) return;
    at(v).project(camera);
    const vis = show();
    const s = `${(((v.x + 1) / 2) * 100).toFixed(2)}%|${(((1 - v.y) / 2) * 100).toFixed(2)}%|${vis ? 1 : 0}`;
    if (s === last.current) return;
    last.current = s;
    const [l, t] = s.split("|");
    e.style.left = l;
    e.style.top = t;
    e.style.opacity = vis ? "1" : "0";
  });
  return null;
}
