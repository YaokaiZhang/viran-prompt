"use client";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { PerspectiveCamera } from "@react-three/drei";
import { studioEnv } from "./core";

const P = new THREE.Vector3();

/**
 * Camera + studio light for one story view. Auto-fits the world box [min, max] into the view
 * (distance and a view offset that centres it), with a slow drift so the scene breathes.
 */
export function ViewRig({
  min,
  max,
  yaw,
  pitch,
  margin = 0.86,
  fov = 30,
  drift = 0.08,
}: {
  min: [number, number, number];
  max: [number, number, number];
  yaw: number;
  pitch: number;
  margin?: number;
  fov?: number;
  drift?: number;
}) {
  const cam = useRef<THREE.PerspectiveCamera>(null);
  const { gl, scene } = useThree();
  useEffect(() => { scene.environment = studioEnv(gl); scene.environmentIntensity = 0.95; }, [gl, scene]);
  const corners = useMemo(() => {
    const out: THREE.Vector3[] = [];
    for (const x of [min[0], max[0]]) for (const y of [min[1], max[1]]) for (const z of [min[2], max[2]]) out.push(new THREE.Vector3(x, y, z));
    return out;
  }, [min, max]);
  const center = useMemo(() => new THREE.Vector3((min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2), [min, max]);
  const st = useRef({ d: 14, ox: 0, oy: 0 });
  useFrame(() => {
    const c = cam.current;
    if (!c) return;
    const t = performance.now() / 1000;
    const yw = yaw + Math.sin(t * 0.12) * drift;
    const pt = pitch + Math.sin(t * 0.08) * drift * 0.25;
    const s = st.current;
    const place = (d: number) => {
      c.position.set(center.x + Math.sin(yw) * Math.cos(pt) * d, center.y + Math.sin(pt) * d, center.z + Math.cos(yw) * Math.cos(pt) * d);
      c.lookAt(center);
      c.updateMatrixWorld();
    };
    place(s.d);
    c.clearViewOffset();
    c.updateProjectionMatrix();
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const k of corners) {
      P.copy(k).project(c);
      x0 = Math.min(x0, P.x); x1 = Math.max(x1, P.x); y0 = Math.min(y0, P.y); y1 = Math.max(y1, P.y);
    }
    const ext = Math.max((x1 - x0) / 2, (y1 - y0) / 2) / margin;
    if (Number.isFinite(ext) && ext > 0) s.d += (s.d * ext - s.d) * 0.5;
    s.ox += ((x0 + x1) / 2 - s.ox) * 0.5;
    s.oy += ((y0 + y1) / 2 - s.oy) * 0.5;
    place(s.d);
    const fh = 1000, fw = c.aspect * 1000;
    c.setViewOffset(fw, fh, (s.ox * fw) / 2, (-s.oy * fh) / 2, fw, fh);
    c.updateProjectionMatrix();
  });
  return (
    <>
      <PerspectiveCamera ref={cam} makeDefault fov={fov} near={0.1} far={200} position={[0, 4, 14]} />
      <ambientLight intensity={0.35} />
      <directionalLight position={[3, 7, 5]} intensity={1.6} />
      <directionalLight position={[-5, 3, -2]} intensity={0.5} />
    </>
  );
}

/** Loop time (s) for a view: plays from t0 while active, otherwise frozen at `still`. */
export function loopT(active: boolean, t0: number, loop: number, still: number) {
  if (!active) return still;
  return ((((performance.now() - t0) / 1000) % loop) + loop) % loop;
}
