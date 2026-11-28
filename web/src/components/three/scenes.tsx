"use client";
import { useEffect, useMemo, useRef, type RefObject } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { Pot3D, type PotPlan, type PotInfo } from "./Pot3D";
import { Anchor } from "./Anchor";
import { ViewRig, loopT } from "./rig";
import { kit, seg, smooth, easeOutCubic, easeOutBack, PAL, JAR, SHEET_H, COIN_H, rng } from "./core";
import { CASCADE, CLIFF_AGG } from "@/data/sim";

export type SceneProps = { active: boolean; t0: number; phone: boolean; pins: RefObject<HTMLDivElement | null>[] };

const dummy = new THREE.Object3D();
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

function Bar({ from, to, w = 0.022, color = PAL.ink, opacity = 1 }: { from: [number, number, number]; to: [number, number, number]; w?: number; color?: string; opacity?: number }) {
  const len = Math.hypot(to[0] - from[0], to[2] - from[2]) || Math.abs(to[1] - from[1]);
  const vertical = Math.abs(to[1] - from[1]) > 0.001;
  return (
    <mesh position={[(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2]} rotation-y={vertical ? 0 : -Math.atan2(to[2] - from[2], to[0] - from[0])}>
      <boxGeometry args={vertical ? [w, len, w] : [len, w * 0.5, w]} />
      <meshBasicMaterial color={color} transparent={opacity < 1} opacity={opacity} />
    </mesh>
  );
}

function Shadow({ x, z, w, d, o = 0.4 }: { x: number; z: number; w: number; d: number; o?: number }) {
  const K = kit();
  return (
    <mesh rotation-x={-Math.PI / 2} position={[x, 0.001, z]}>
      <planeGeometry args={[w, d]} />
      <meshBasicMaterial map={K.blobMap} transparent depthWrite={false} opacity={o} />
    </mesh>
  );
}

/** A standing tender sheet (the published spec, the re-tender). */
function StandingSheet({ refObj, position, rotY = 0, scale = 1 }: { refObj?: RefObject<THREE.Mesh | null>; position: [number, number, number]; rotY?: number; scale?: number }) {
  const K = kit();
  return (
    <mesh ref={refObj} position={position} rotation={[Math.PI / 2 - 0.12, 0, rotY]} scale={scale} geometry={K.sheetGeo} material={K.sheetMats} />
  );
}

/* ================================================================== 01 · too late, watch the money */
const P1_LANDS = [2.35, 3.45, 4.55];
const P1_PUB = 6.1;
const PLAN1: PotPlan = {
  loop: 11, fillStart: 0, fillDur: 1.6, fallFrom: 3.9, drainStart: 2.3, drainDur: 5.4, drainPow: 1.2, flight: 1.4,
  resetStart: 9.4, sheets: 3, arc: 0.9, still: 8.6, sheetScale: 0.8, miniScale: 0.7,
  target: (k) => [P1_LANDS[k], 0, 0.95, -0.08 + k * 0.05],
};
export function SceneOpening({ active, t0, phone, pins }: SceneProps) {
  const info = useRef<PotInfo>({ t: 0, level: 1, red: 0, landed: 0 });
  const spec = useRef<THREE.Mesh>(null);
  useFrame(() => {
    const t = info.current.t;
    if (spec.current) spec.current.rotation.z = Math.sin(t * 0.6) * 0.03;
  });
  return (
    <>
      <ViewRig min={[-1.2, 0, -1.1]} max={[7.3, 3.2, 1.5]} yaw={phone ? 1.0 : 0.5} pitch={phone ? 0.5 : 0.36} margin={phone ? 1.12 : 1.0} />
      <Pot3D plan={PLAN1} active={active} t0={t0} seed={11} onFrame={(i) => (info.current = i)} />
      {/* the timeline: money moves early, the notice is published late */}
      <Bar from={[1.5, 0.004, 0.95]} to={[6.6, 0.004, 0.95]} w={0.03} />
      {P1_LANDS.map((x) => <Bar key={x} from={[x, 0, 1.25]} to={[x, 0.004, 1.4]} w={0.018} color="#9a9a9a" />)}
      <Bar from={[P1_LANDS[0] - 0.2, 0, 1.45]} to={[P1_LANDS[0] - 0.2, 0.004, 1.75]} w={0.02} color={PAL.flow} />
      <Bar from={[P1_PUB, 0, 0.95]} to={[P1_PUB, 2.1, 0.95]} w={0.022} />
      <StandingSheet refObj={spec} position={[P1_PUB + 0.62, 0.84, 0.62]} rotY={-0.22} scale={1.2} />
      <Shadow x={P1_PUB + 0.62} z={0.75} w={2} d={1.2} o={0.35} />
      <Anchor el={pins[0]} at={(v) => v.set(P1_LANDS[0] - 0.2, 0.004, 1.75)} />
      <Anchor el={pins[1]} at={(v) => v.set(P1_PUB, 2.1, 0.95)} />
    </>
  );
}

/* ================================================================== 02 · EU-money cliff */
const ROWS = [1, 0.82, 1.12, 0.7, 0.94, 0.6];
const MONTHS = CLIFF_AGG.length;
const DX = 0.5, DZ = 0.56;
const CLIFF = { aug: 8, dec: 12 };
const STACK_MAX = 22;
export function SceneCliff({ active, t0, phone, pins }: SceneProps) {
  const K = kit();
  const coins = useRef<THREE.InstancedMesh>(null);
  const tiles = useRef<THREE.InstancedMesh>(null);
  const wall = useRef<THREE.Mesh>(null);
  const wallMat = useMemo(() => new THREE.MeshBasicMaterial({ color: PAL.stop, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }), []);
  const tileMat = useMemo(() => new THREE.MeshBasicMaterial({ map: K.hatchDisc, transparent: true, depthWrite: false }), [K]);
  const cells = useMemo(() => {
    const out: { x: number; z: number; n: number; m: number; r: number; jit: number }[] = [];
    const rand = rng(3);
    ROWS.forEach((f, r) => {
      for (let m = 0; m < MONTHS; m++) {
        const v = CLIFF_AGG[m] * f * (0.86 + rand() * 0.28);
        const n = m > CLIFF.dec ? 0 : Math.max(2, Math.min(STACK_MAX, Math.round(v * 18)));
        out.push({ x: (m - (MONTHS - 1) / 2) * DX, z: (r - (ROWS.length - 1) / 2) * DZ, n, m, r, jit: rand() });
      }
    });
    return out;
  }, []);
  const total = cells.reduce((a, c) => a + c.n, 0);
  const stopCells = cells.filter((c) => c.m > CLIFF.dec);
  useEffect(() => {
    const m = coins.current;
    if (!m) return;
    const col = new THREE.Color();
    let i = 0;
    for (const c of cells) for (let k = 0; k < c.n; k++) {
      const surge = c.m >= 6 && c.m <= CLIFF.dec;
      col.set(k === c.n - 1 && surge ? PAL.flowB : surge && k % 5 === 2 ? PAL.flowB : (k + c.r) % 7 === 3 ? PAL.coal : PAL.silver);
      m.setColorAt(i++, col);
    }
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [cells]);
  const LOOP = 12;
  const tRef = useRef(0);
  useFrame(() => {
    const t = loopT(active, t0, LOOP, 7.5);
    tRef.current = t;
    const cm = coins.current!, tm = tiles.current!;
    const collapse = seg(t, 10.3, 11.6);
    let i = 0;
    for (const c of cells) {
      const start = 0.35 + c.m * 0.3 + c.r * 0.05;
      for (let k = 0; k < c.n; k++) {
        const tk = start + k * 0.03;
        const u = seg(t, tk, tk + 0.32);
        if (u <= 0 || collapse >= 1) { cm.setMatrixAt(i++, ZERO); continue; }
        const g = 1 - (1 - u) * (1 - u);
        const y = COIN_H * (0.5 + k * 1.02) + (1 - g) * 1.6 - collapse * collapse * 2;
        dummy.position.set(c.x + Math.sin(k * 1.7 + c.jit * 9) * 0.012, Math.max(-1, y), c.z + Math.cos(k * 2.1 + c.jit * 5) * 0.012);
        dummy.rotation.set(Math.sin(k + c.jit) * 0.04, k * 0.7 + c.jit * 6, Math.cos(k * 1.3) * 0.04);
        dummy.scale.setScalar(1 - collapse);
        dummy.updateMatrix();
        cm.setMatrixAt(i++, dummy.matrix);
      }
    }
    cm.instanceMatrix.needsUpdate = true;
    // the cliff: wall rises at 31 Dec, after it only red hatch
    const w = easeOutCubic(seg(t, 4.3, 5.0)) * (1 - collapse);
    wallMat.opacity = 0.14 * w;
    if (wall.current) { wall.current.scale.y = Math.max(0.001, w); wall.current.position.y = 0.7 * Math.max(0.001, w); }
    stopCells.forEach((c, j) => {
      const u = easeOutBack(seg(t, 4.8 + (c.m - CLIFF.dec) * 0.2 + c.r * 0.04, 5.3 + (c.m - CLIFF.dec) * 0.2 + c.r * 0.04));
      const s = Math.max(0, u) * (1 - collapse);
      dummy.position.set(c.x, 0.004, c.z);
      dummy.rotation.set(-Math.PI / 2, 0, 0);
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      tm.setMatrixAt(j, s > 0.001 ? dummy.matrix : ZERO);
    });
    tm.instanceMatrix.needsUpdate = true;
  });
  const xAug = (CLIFF.aug - (MONTHS - 1) / 2) * DX, xDec = (CLIFF.dec + 0.5 - (MONTHS - 1) / 2) * DX;
  const zF = ((ROWS.length - 1) / 2) * DZ + 0.4, zB = -((ROWS.length - 1) / 2) * DZ - 0.4;
  const hx = ((MONTHS - 1) / 2) * DX + 0.4;
  return (
    <>
      <ViewRig min={[-hx, 0, zB]} max={[hx, 1.9, zF]} yaw={phone ? 0.62 : 0.5} pitch={phone ? 0.62 : 0.5} margin={phone ? 1.02 : 0.9} drift={0.06} />
      <Shadow x={-0.5} z={0} w={hx * 2.1} d={(zF - zB) * 1.5} o={0.22} />
      <instancedMesh ref={coins} args={[K.coinGeo, K.coinMats, total]} frustumCulled={false} />
      <instancedMesh ref={tiles} args={[undefined, tileMat, stopCells.length]} frustumCulled={false}>
        <circleGeometry args={[0.235, 40]} />
      </instancedMesh>
      <Bar from={[-hx, 0.003, zF]} to={[hx, 0.003, zF]} w={0.02} />
      <Bar from={[xAug, 0.003, zF]} to={[xAug, 0.003, zF + 0.25]} w={0.02} />
      <mesh ref={wall} position={[xDec, 0, 0]} rotation-y={Math.PI / 2} material={wallMat}>
        <planeGeometry args={[zF - zB, 1.4]} />
      </mesh>
      <Bar from={[xDec, 0, zF]} to={[xDec, 2.3, zF]} w={0.022} color={PAL.stop} />
      <Anchor el={pins[0]} at={(v) => v.set(xAug, 0.004, zF + 0.25)} show={() => tRef.current > 2.8 && tRef.current < 11} />
      <Anchor el={pins[1]} at={(v) => v.set(xDec, 2.3, zF)} show={() => tRef.current > 4.4 && tRef.current < 11} />
    </>
  );
}

/* ================================================================== 03 · follow the EIB loan */
const BAND = [2.0, 6.2];
const P3_LANDS = [2.35, 2.95, 3.7, 4.3, 5.05, 5.8];
const PLAN3: PotPlan = {
  loop: 12.5, fillStart: 0.4, fillDur: 2.0, fallFrom: 4.3, fallSpread: 0.12, fallDur: 0.8, drainStart: 4.3, drainDur: 5.0, drainPow: 1.1, flight: 1.4,
  resetStart: 11.0, sheets: 6, arc: 0.9, still: 10.2, sheetScale: 0.62, miniScale: 0.6, keep: 0.38,
  target: (k) => [P3_LANDS[k], 0, 0.85 + (k % 2) * 0.35, -0.15 + Math.sin(k * 2) * 0.12],
};
export function SceneLoan({ active, t0, phone, pins }: SceneProps) {
  const info = useRef<PotInfo>({ t: 0, level: 0, red: 0, landed: 0 });
  const band = useRef<THREE.MeshBasicMaterial>(null);
  useFrame(() => {
    const t = info.current.t;
    if (band.current) band.current.opacity = 0.16 * smooth(seg(t, 3.2, 4.2)) * (1 - seg(t, 11.2, 12.2));
  });
  return (
    <>
      <ViewRig min={[-1.2, 0, -1.1]} max={[6.6, 4.2, 1.8]} yaw={phone ? 1.0 : 0.48} pitch={phone ? 0.42 : 0.32} margin={phone ? 1.12 : 1.0} />
      <Pot3D plan={PLAN3} active={active} t0={t0} seed={23} onFrame={(i) => (info.current = i)} />
      <Bar from={[1.4, 0.004, 1.0]} to={[6.6, 0.004, 1.0]} w={0.026} />
      <mesh rotation-x={-Math.PI / 2} position={[(BAND[0] + BAND[1]) / 2, 0.003, 1.0]}>
        <planeGeometry args={[BAND[1] - BAND[0], 1.4]} />
        <meshBasicMaterial ref={band} color={PAL.flowB} transparent opacity={0} depthWrite={false} />
      </mesh>
      <Bar from={[BAND[0], 0, 0.3]} to={[BAND[0], 0.004, 1.7]} w={0.02} color={PAL.flow} />
      <Bar from={[BAND[1], 0, 0.3]} to={[BAND[1], 0.004, 1.7]} w={0.02} color={PAL.flow} />
      <Anchor el={pins[0]} at={(v) => v.set(0, JAR.top + 0.25, 0)} show={() => info.current.t < 4.6 || info.current.t > 12.2} />
      <Anchor el={pins[1]} at={(v) => v.set((BAND[0] + BAND[1]) / 2, 0.004, 1.7)} show={() => info.current.t > 3.6 && info.current.t < 11.4} />
      <Anchor el={pins[2]} at={(v) => v.set(-0.9, 0.05, 0.9)} />
    </>
  );
}

/* ================================================================== 04 · the cap runs out first */
const TILES = 24, SPENT = 15;
const TX0 = 1.75, TW = 0.25;
const tileX = (k: number) => TX0 + k * TW;
const PLAN4: PotPlan = {
  loop: 12.6, fillStart: 0, fillDur: 1.3, fallFrom: 3.9, drainStart: 1.9, drainDur: 6.0, drainPow: 1, flight: 1.1,
  resetStart: 11.6, sheets: SPENT, arc: 0.6, still: 10.5, sheetScale: 0.21, miniScale: 0.3,
  target: (k) => [tileX(k), 0.02, 0.9, 0],
};
const MONTH_DUR = PLAN4.drainDur / SPENT;
export function SceneCap({ active, t0, phone, pins }: SceneProps) {
  const info = useRef<PotInfo>({ t: 0, level: 1, red: 0, landed: 0 });
  const K = kit();
  const cursor = useRef<THREE.Group>(null);
  const hatch = useRef<THREE.Mesh>(null);
  const re = useRef<THREE.Mesh>(null);
  const hatchMat = useMemo(() => {
    const t = K.hatchRect.clone();
    t.repeat.set(((TILES - SPENT) * TW) / 0.16, 0.5 / 0.16);
    t.needsUpdate = true;
    return new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0, depthWrite: false, map: t });
  }, [K]);
  const tileMats = useMemo(() => Array.from({ length: TILES }, () => new THREE.MeshStandardMaterial({ color: "#e9e9e6", roughness: 0.85 })), []);
  const spentC = useMemo(() => new THREE.Color(PAL.coal), []);
  const idleC = useMemo(() => new THREE.Color("#e9e9e6"), []);
  const emptyAt = PLAN4.drainStart + PLAN4.drainDur + (PLAN4.flight ?? 1);
  useFrame(() => {
    const t = info.current.t;
    // calendar cursor walks at a steady pace: one tile per month of spend, to the contract's end date
    const k = Math.min(TILES, Math.max(0, (t - PLAN4.drainStart - (PLAN4.flight ?? 1)) / MONTH_DUR));
    if (cursor.current) cursor.current.position.x = TX0 - TW / 2 + k * TW;
    const red = info.current.red;
    const paid = Math.floor(Math.min(SPENT, Math.max(0, k)));
    tileMats.forEach((m, j) => m.color.copy(j < paid && info.current.t < PLAN4.resetStart + 0.3 ? spentC : idleC));
    hatchMat.opacity = red;
    if (hatch.current) { hatch.current.scale.x = Math.max(0.001, red); hatch.current.position.x = tileX(SPENT) - TW / 2 + ((TILES - SPENT) * TW * Math.max(0.001, red)) / 2; }
    if (re.current) {
      const u = easeOutBack(seg(t, emptyAt + 0.2, emptyAt + 0.9)) * (1 - seg(t, PLAN4.resetStart, PLAN4.resetStart + 0.6));
      re.current.scale.setScalar(Math.max(0.001, u * 0.7));
      re.current.position.y = 0.5 * Math.max(0, u) + 0.02;
    }
  });
  return (
    <>
      <ViewRig min={[-1.3, 0, -1.2]} max={[TX0 + TILES * TW + 0.2, 3.4, 1.4]} yaw={phone ? 1.0 : 0.5} pitch={phone ? 0.52 : 0.42} margin={phone ? 1.12 : 1.0} />
      <Pot3D plan={PLAN4} active={active} t0={t0} seed={31} marks onFrame={(i) => (info.current = i)} />
      {/* the calendar: 24 months of contract */}
      {Array.from({ length: TILES }, (_, k) => (
        <mesh key={k} position={[tileX(k), 0.025, 0.9]} material={tileMats[k]}>
          <boxGeometry args={[TW - 0.035, 0.05, 0.46]} />
        </mesh>
      ))}
      <mesh ref={hatch} rotation-x={-Math.PI / 2} position={[tileX(SPENT), 0.053, 0.9]} material={hatchMat}>
        <planeGeometry args={[(TILES - SPENT) * TW, 0.5]} />
      </mesh>
      <Bar from={[TX0 - TW / 2, 0.004, 1.2]} to={[TX0 + TILES * TW, 0.004, 1.2]} w={0.018} color="#9a9a9a" />
      <Bar from={[TX0 + (TILES - 0.5) * TW, 0, 0.9]} to={[TX0 + (TILES - 0.5) * TW, 0.7, 0.9]} w={0.018} />
      <group ref={cursor} position={[TX0, 0, 0.9]}>
        <Bar from={[0, 0, 0]} to={[0, 0.5, 0]} w={0.02} color={PAL.ink} />
      </group>
      <StandingSheet refObj={re} position={[tileX(SPENT) - 0.05, 0.3, 0.55]} rotY={-0.12} scale={0.001} />
      <Anchor el={pins[0]} at={(v) => v.set(-1.12, 0.2, 0)} show={() => info.current.red > 0.5} />
      <Anchor el={pins[1]} at={(v) => v.set(TX0 + (TILES - 0.5) * TW, 0.7, 0.9)} />
      <Anchor el={pins[2]} at={(v) => v.set(tileX(SPENT) - 0.05, 0.75, 0.55)} show={() => info.current.t > emptyAt + 0.5 && info.current.t < PLAN4.resetStart} />
    </>
  );
}

/* ================================================================== 06 · buyers copy buyers */
const SC = 0.0105;
const TOWN = CASCADE.pts.map(([x, y]) => [(x - 420) * SC, (y - 310) * SC] as [number, number]);
const reachT = (i: number) => (CASCADE.dist[i] < 0 ? Infinity : 0.7 + CASCADE.dist[i] * 1.55 + ((i * 37) % 10) * 0.035);
export function SceneCascade({ active, t0, phone, pins }: SceneProps) {
  const K = kit();
  const coins = useRef<THREE.InstancedMesh>(null);
  const sheets = useRef<THREE.InstancedMesh>(null);
  const travel = useRef<THREE.InstancedMesh>(null);
  const rings = useRef<(THREE.Mesh | null)[]>([]);
  const ringMats = useMemo(() => TOWN.map(() => new THREE.MeshBasicMaterial({ color: PAL.flowB, transparent: true, opacity: 0, depthWrite: false })), []);
  const N = TOWN.length, PER = 3;
  const edges = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const arr: number[] = [];
    for (const [a, b] of CASCADE.edges) arr.push(TOWN[a][0], 0.004, TOWN[a][1], TOWN[b][0], 0.004, TOWN[b][1]);
    g.setAttribute("position", new THREE.Float32BufferAttribute(arr, 3));
    return g;
  }, []);
  const LOOP = 11;
  const tRef = useRef(0);
  const silver = useMemo(() => new THREE.Color(PAL.silver), []);
  const green = useMemo(() => new THREE.Color(PAL.flowB), []);
  const col = useMemo(() => new THREE.Color(), []);
  useFrame(() => {
    const t = loopT(active, t0, LOOP, 8);
    tRef.current = t;
    const fade = seg(t, 9.6, 10.6);
    const cm = coins.current!, sm = sheets.current!, tm = travel.current!;
    for (let i = 0; i < N; i++) {
      const [x, z] = TOWN[i];
      const r = reachT(i);
      const lit = t >= r && fade < 0.5;
      const pop = seg(t, r, r + 0.5);
      for (let k = 0; k < PER; k++) {
        const j = i * PER + k;
        const bounce = lit ? Math.sin(Math.min(1, seg(t, r + k * 0.06, r + 0.4 + k * 0.06)) * Math.PI) * 0.12 : 0;
        dummy.position.set(x + (k === 2 ? 0.05 : 0), COIN_H * (0.5 + k) + bounce, z + (k === 1 ? 0.03 : 0));
        dummy.rotation.set(0, i + k, 0);
        dummy.scale.setScalar(i === CASCADE.origin ? 1.25 : 0.95);
        dummy.updateMatrix();
        cm.setMatrixAt(j, dummy.matrix);
        cm.setColorAt(j, col.copy(lit ? green : silver).lerp(silver, lit ? 0 : 0));
      }
      // the tender each town publishes
      const s = lit ? easeOutBack(pop) : 0;
      dummy.position.set(x + 0.02, 0.2 + s * 0.16, z - 0.02);
      dummy.rotation.set(0.25, -0.25 + (i % 5) * 0.08, 0);
      dummy.scale.setScalar(Math.max(0, s) * 0.3 * (1 - fade));
      dummy.updateMatrix();
      sm.setMatrixAt(i, s > 0.001 ? dummy.matrix : ZERO);
      // the copied spec travelling from the town it copies
      const p = CASCADE.parent[i];
      const u = seg(t, r - 0.9, r - 0.05);
      if (p >= 0 && u > 0 && u < 1 && fade < 0.5) {
        const [px, pz] = TOWN[p];
        dummy.position.set(px + (x - px) * u, 0.25 + Math.sin(u * Math.PI) * 0.35, pz + (z - pz) * u);
        dummy.rotation.set(0.4, u * 3, 0.2);
        dummy.scale.setScalar(0.16);
        dummy.updateMatrix();
        tm.setMatrixAt(i, dummy.matrix);
      } else tm.setMatrixAt(i, ZERO);
      // ripple
      const ring = rings.current[i];
      const ru = seg(t, r, r + 1.3);
      if (ring) {
        ring.visible = ru > 0 && ru < 1 && fade < 0.5;
        ring.scale.setScalar(0.15 + ru * 0.75);
        ringMats[i].opacity = 0.7 * (1 - ru);
      }
    }
    cm.instanceMatrix.needsUpdate = true;
    if (cm.instanceColor) cm.instanceColor.needsUpdate = true;
    sm.instanceMatrix.needsUpdate = true;
    tm.instanceMatrix.needsUpdate = true;
  });
  const o = TOWN[CASCADE.origin];
  const d1i = CASCADE.dist.reduce((best, d, i) => (d === 1 && TOWN[i][0] < (best < 0 ? 99 : TOWN[best][0]) ? i : best), -1);
  const d1 = TOWN[d1i];
  const d3i = CASCADE.dist.reduce((best, d, i) => (d === 3 && TOWN[i][0] > (best < 0 ? -99 : TOWN[best][0]) ? i : best), -1);
  const d3 = TOWN[d3i];
  return (
    <>
      <ViewRig min={[-3.6, 0, -2.6]} max={[3.6, 0.5, 2.6]} yaw={phone ? 0.25 : 0.2} pitch={phone ? 0.95 : 0.78} margin={phone ? 1.08 : 0.92} drift={0.05} />
      <lineSegments geometry={edges}>
        <lineBasicMaterial color="#d2d2d2" />
      </lineSegments>
      <instancedMesh ref={coins} args={[K.coinGeo, K.coinMats, N * PER]} frustumCulled={false} />
      <instancedMesh ref={sheets} args={[K.sheetGeo, K.sheetMats, N]} frustumCulled={false} />
      <instancedMesh ref={travel} args={[K.sheetGeo, K.sheetMats, N]} frustumCulled={false} />
      {TOWN.map(([x, z], i) => (
        <mesh key={i} ref={(m) => { rings.current[i] = m; }} position={[x, 0.006, z]} rotation-x={-Math.PI / 2} material={ringMats[i]} visible={false}>
          <ringGeometry args={[0.92, 1, 48]} />
        </mesh>
      ))}
      <Anchor el={pins[0]} at={(v) => v.set(o[0], 0.6, o[1])} />
      <Anchor el={pins[1]} at={(v) => v.set(d1[0], 0.5, d1[1])} show={() => tRef.current > reachT(d1i) && tRef.current < 10} />
      <Anchor el={pins[2]} at={(v) => v.set(d3[0], 0.5, d3[1])} show={() => tRef.current > reachT(d3i) && tRef.current < 10} />
    </>
  );
}

export const SHEET_THICK = SHEET_H;
