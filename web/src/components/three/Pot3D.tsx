"use client";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { kit, heap, glassMaterial, jarProfile, JAR, cubic, seg, smooth, easeOutCubic, SHEET_H, PAL } from "./core";

/** When things happen in one loop of a pot (seconds). */
export type PotPlan = {
  loop: number;
  fillStart: number;
  fillDur: number;
  /** y the coins fall from, and how far from the centre they start (0 = a single column). */
  fallFrom?: number;
  fallSpread?: number;
  fallDur?: number;
  drainStart: number;
  drainDur: number;
  /** >1 = the drain accelerates as the pot empties. */
  drainPow?: number;
  flight?: number;
  /** When red fades and the landed sheets leave. */
  resetStart: number;
  sheets: number;
  /** Landing spot (local to the pot group) of sheet k, plus yaw. */
  target: (k: number) => [number, number, number, number];
  /** Arc height above the jar mouth. */
  arc?: number;
  /** Where in the loop to freeze when not playing. */
  still?: number;
  /** Size of landed sheets (1 = A4-ish tender) and of the flying ones. */
  sheetScale?: number;
  miniScale?: number;
  /** Share of coins that stay in the pot (0 = drains to empty and turns red). */
  keep?: number;
};

export type PotInfo = { t: number; level: number; red: number; landed: number };

const dummy = new THREE.Object3D();
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

/** Level (0..1) of coins in the jar at loop time t. */
export function potLevel(p: PotPlan, t: number) {
  const pow = p.drainPow ?? 1.6;
  if (t < p.drainStart) return seg(t, p.fillStart, p.fillStart + p.fillDur);
  const f = Math.pow(seg(t, p.drainStart, p.drainStart + p.drainDur), 1 / pow);
  return 1 - f * (1 - (p.keep ?? 0));
}

/**
 * The money pot: a glass mason jar, a heap of minted coins, and the tender sheets the coins become.
 * Driven purely by time; `active` false freezes on `plan.still`.
 */
export function Pot3D({
  plan,
  active,
  t0,
  seed = 7,
  marks = false,
  onFrame,
  position,
  scale = 1,
  showSheets = true,
  once = false,
}: {
  plan: PotPlan;
  active: boolean;
  t0: number;
  seed?: number;
  marks?: boolean;
  onFrame?: (i: PotInfo) => void;
  position?: [number, number, number];
  scale?: number;
  showSheets?: boolean;
  /** Play once from t0, then hold on `plan.still` for good (story chapters). The Cover loops. */
  once?: boolean;
}) {
  const K = kit();
  const H = heap(seed);
  const N = H.n;
  const coins = useRef<THREE.InstancedMesh>(null);
  const minis = useRef<THREE.InstancedMesh>(null);
  const stack = useRef<THREE.InstancedMesh>(null);
  const hatch = useRef<THREE.Mesh>(null);
  const glass = useMemo(() => [glassMaterial(THREE.BackSide, 0.75), glassMaterial(THREE.FrontSide, 1)], []);
  const rimMat = useMemo(() => glassMaterial(THREE.FrontSide, 1.4, 1.2), []);
  const baseMat = useMemo(() => glassMaterial(THREE.FrontSide, 1.6, 1.6), []);
  const lathe = useMemo(() => new THREE.LatheGeometry(jarProfile(), 72), []);
  const hatchMat = useMemo(() => new THREE.MeshBasicMaterial({ map: K.hatchMap, transparent: true, depthWrite: false, opacity: 0 }), [K]);
  const blobMat = useMemo(() => new THREE.MeshBasicMaterial({ map: K.blobMap, transparent: true, depthWrite: false, opacity: 0.55 }), [K]);
  const blob2 = useMemo(() => new THREE.MeshBasicMaterial({ map: K.blobMap, transparent: true, depthWrite: false, opacity: 0 }), [K]);
  const markMat = useMemo(() => new THREE.MeshBasicMaterial({ color: PAL.ink, transparent: true, opacity: 0.55 }), []);

  // per-coin schedule
  const sched = useMemo(() => {
    const pow = plan.drainPow ?? 1.6;
    const land = new Float32Array(N), dep = new Float32Array(N), grp = new Int16Array(N);
    const M = Math.max(1, Math.round(N * (1 - (plan.keep ?? 0))));
    const per = M / plan.sheets;
    for (let k = 0; k < N; k++) {
      const j = N - 1 - k;
      land[k] = plan.fillStart + (k / N) * plan.fillDur;
      dep[k] = j < M ? plan.drainStart + plan.drainDur * Math.pow(j / M, pow) : Infinity;
      grp[k] = Math.min(plan.sheets - 1, Math.floor(Math.min(j, M - 1) / per));
    }
    const flight = plan.flight ?? 1.5;
    const arrive = Array.from({ length: plan.sheets }, (_, g) => {
      const jLast = Math.min(M - 1, Math.floor((g + 1) * per) - 1);
      return plan.drainStart + plan.drainDur * Math.pow(jLast / M, pow) + flight;
    });
    const targets = Array.from({ length: plan.sheets }, (_, g) => plan.target(g));
    return { land, dep, grp, arrive, targets, flight };
  }, [plan, N]);

  useEffect(() => {
    const m = coins.current;
    if (!m) return;
    const c = new THREE.Color();
    for (let i = 0; i < N; i++) { c.setRGB(H.color[i * 3], H.color[i * 3 + 1], H.color[i * 3 + 2]); m.setColorAt(i, c); }
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    const mm = minis.current;
    if (mm) {
      c.set("#bfeed6");
      for (let i = 0; i < N; i++) mm.setColorAt(i, c);
      if (mm.instanceColor) mm.instanceColor.needsUpdate = true;
    }
  }, [H, N]);

  const frozen = useRef<number | null>(null);
  const played = useRef(false);
  useFrame(() => {
    if (!active && frozen.current !== null) return;
    const now = performance.now();
    const stillT = plan.still ?? plan.drainStart + plan.drainDur * 0.35;
    // play-once holds on the last moment before the loop resets: every sheet has landed
    const holdT = once ? plan.resetStart - 0.02 : stillT;
    let t: number;
    if (once && played.current) t = holdT;
    else if (!active) t = holdT;
    else if (once) { const e = (now - t0) / 1000; if (e >= holdT) { played.current = true; t = holdT; } else t = Math.max(0, e); }
    else t = (((now - t0) / 1000) % plan.loop + plan.loop) % plan.loop;
    frozen.current = active ? null : t;
    const { land, dep, grp, arrive, targets, flight } = sched;
    const fallFrom = plan.fallFrom ?? 4.6, spread = plan.fallSpread ?? 0.35, fallDur = plan.fallDur ?? 0.55;
    const arc = plan.arc ?? 1.2;
    const cm = coins.current!, mm = minis.current!, sm = stack.current!;
    for (let k = 0; k < N; k++) {
      const px = H.pos[k * 3], py = H.pos[k * 3 + 1], pz = H.pos[k * 3 + 2];
      const rx = H.rot[k * 3], ry = H.rot[k * 3 + 1], rz = H.rot[k * 3 + 2];
      const L = land[k], D = dep[k];
      let showMini = false;
      if (t < L - fallDur || t >= D + flight) {
        cm.setMatrixAt(k, ZERO);
      } else if (t < L) {
        const u = (t - (L - fallDur)) / fallDur;
        const g = u * u;
        dummy.position.set(px * (spread + (1 - spread) * g), fallFrom + (py - fallFrom) * g, pz * (spread + (1 - spread) * g));
        dummy.rotation.set(rx + (1 - u) * 3.1, ry + (1 - u) * 2, rz + (1 - u) * 1.7);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        cm.setMatrixAt(k, dummy.matrix);
      } else if (t < D) {
        const gone = D === Infinity ? seg(t, plan.loop - 0.7, plan.loop - 0.05) : 0;
        dummy.position.set(px, py - gone * 0.3, pz);
        dummy.rotation.set(rx, ry, rz);
        dummy.scale.setScalar(1 - gone);
        dummy.updateMatrix();
        cm.setMatrixAt(k, dummy.matrix);
      } else {
        const u0 = (t - D) / flight;
        const u = 1 - Math.pow(1 - u0, 1.7);
        const [tx, ty, tz] = targets[grp[k]];
        const mx = px * 0.25, mz = pz * 0.25, top = JAR.top + arc;
        const x = cubic(px, mx, tx * 0.55, tx, u);
        const y = cubic(py, top + 0.4, ty + arc + 1.2, ty + SHEET_H * 4, u);
        const z = cubic(pz, mz, tz, tz, u);
        const morph = smooth(seg(u, 0.42, 0.62));
        const s = 1 - morph;
        dummy.position.set(x, y, z);
        dummy.rotation.set(rx + u * 7, ry + u * 3, rz + u * 5);
        dummy.scale.setScalar(s);
        dummy.updateMatrix();
        cm.setMatrixAt(k, s > 0.001 ? dummy.matrix : ZERO);
        if (k % 4 === 0 && morph > 0 && u < 0.985) {
          const grow = (0.22 + 0.4 * easeOutCubic(seg(u, 0.55, 1))) * (plan.miniScale ?? 1);
          dummy.scale.set(morph * grow, morph * grow, morph * grow);
          const settle = 1 - seg(u, 0.6, 1);
          dummy.rotation.set(settle * (1.1 + Math.sin(k) * 0.6), targets[grp[k]][3] + settle * (k % 7), settle * Math.cos(k) * 0.8);
          dummy.updateMatrix();
          mm.setMatrixAt(k, dummy.matrix);
          showMini = true;
        }
      }
      if (!showMini) mm.setMatrixAt(k, ZERO);
    }
    cm.instanceMatrix.needsUpdate = true;
    mm.instanceMatrix.needsUpdate = true;

    // landed sheets
    let landed = 0;
    const exit = plan.resetStart;
    for (let g = 0; g < plan.sheets; g++) {
      const a = arrive[g];
      const [tx, ty, tz, yaw] = targets[g];
      const u = seg(t, a - 0.3, a);
      const e = seg(t, exit + g * 0.035, exit + 0.7 + g * 0.035);
      if (u <= 0 || e >= 1 || !showSheets) { sm.setMatrixAt(g, ZERO); continue; }
      if (u >= 1) landed++;
      const ee = e * e;
      dummy.position.set(tx + ee * 2.2, ty + (1 - easeOutCubic(u)) * 0.5 + SHEET_H / 2, tz);
      dummy.rotation.set(0, yaw + (1 - u) * 0.5, 0);
      dummy.scale.setScalar((0.6 + 0.4 * easeOutCubic(u)) * (1 - ee) * (plan.sheetScale ?? 1));
      dummy.updateMatrix();
      sm.setMatrixAt(g, dummy.matrix);
    }
    sm.instanceMatrix.needsUpdate = true;

    const emptyAt = plan.drainStart + plan.drainDur;
    const red = (plan.keep ?? 0) > 0 ? 0 : seg(t, emptyAt - 0.1, emptyAt + 0.5) * (1 - seg(t, exit + 0.4, plan.loop - 0.05));
    glass[0].uniforms.uRed.value = red;
    glass[1].uniforms.uRed.value = red;
    rimMat.uniforms.uRed.value = red;
    baseMat.uniforms.uRed.value = red;
    hatchMat.opacity = red;
    blob2.opacity = 0.5 * Math.min(1, landed);
    if (hatch.current) hatch.current.visible = red > 0.01;
    onFrame?.({ t, level: potLevel(plan, t), red, landed });
  });

  const tgt0 = plan.target(0);
  return (
    <group position={position} scale={scale}>
      {/* contact shadows */}
      <mesh rotation-x={-Math.PI / 2} position={[0.05, 0.002, 0.05]} material={blobMat} renderOrder={0}>
        <planeGeometry args={[3.6, 3.6]} />
      </mesh>
      {showSheets && (
        <mesh rotation-x={-Math.PI / 2} position={[tgt0[0], 0.003, tgt0[2]]} material={blob2}>
          <planeGeometry args={[2.4, 2.8]} />
        </mesh>
      )}
      {/* coins */}
      <instancedMesh ref={coins} args={[K.coinGeo, K.coinMats, N]} frustumCulled={false} />
      <instancedMesh ref={minis} args={[K.sheetGeo, K.sheetMats, N]} frustumCulled={false} />
      <instancedMesh ref={stack} args={[K.sheetGeo, K.sheetMats, plan.sheets]} frustumCulled={false} />
      {/* empty: red hatch on the floor of the jar */}
      <mesh ref={hatch} rotation-x={-Math.PI / 2} position={[0, 0.125, 0]} material={hatchMat} renderOrder={1} visible={false}>
        <circleGeometry args={[1.0, 64]} />
      </mesh>
      {/* glass */}
      <mesh geometry={lathe} material={glass[0]} renderOrder={2} />
      <mesh position={[0, 0.06, 0]} material={baseMat} renderOrder={3}>
        <cylinderGeometry args={[1.07, 1.1, 0.12, 64, 1]} />
      </mesh>
      {[2.88, 2.97, 3.06].map((y) => (
        <mesh key={y} position={[0, y, 0]} rotation-x={Math.PI / 2} material={rimMat} renderOrder={4}>
          <torusGeometry args={[0.868, 0.016, 8, 72]} />
        </mesh>
      ))}
      <mesh position={[0, JAR.top, 0]} rotation-x={Math.PI / 2} material={rimMat} renderOrder={4}>
        <torusGeometry args={[0.835, 0.03, 10, 72]} />
      </mesh>
      {marks && [0.25, 0.5, 0.75, 1].map((f) => (
        <mesh key={f} position={[0, 0.16 + f * (JAR.fillTop - 0.16), 0]} rotation-x={Math.PI / 2} material={markMat} renderOrder={5}>
          <torusGeometry args={[1.125, 0.006, 4, 72, Math.PI * 0.5]} />
        </mesh>
      ))}
      <mesh geometry={lathe} material={glass[1]} renderOrder={6} />
    </group>
  );
}
