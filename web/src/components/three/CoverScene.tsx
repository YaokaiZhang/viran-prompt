"use client";
import { useEffect, useMemo, useRef, type RefObject } from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Pot3D, type PotPlan, type PotInfo } from "./Pot3D";
import { Anchor } from "./Anchor";
import { studioEnv, fitDistance, JAR, SHEET_H } from "./core";

export type CoverPhase = "FILLING" | "DRAINING" | "EMPTY";

const STACK: [number, number] = [2.6, 0.05];
export const COVER_PLAN: PotPlan = {
  loop: 13,
  fillStart: 0.2,
  fillDur: 2.1,
  fallFrom: 4.6,
  fallSpread: 0.3,
  drainStart: 3.2,
  drainDur: 6.4,
  drainPow: 1.5,
  flight: 1.5,
  resetStart: 11.6,
  sheets: 14,
  arc: 1.1,
  still: 6.2,
  target: (k) => [STACK[0] + Math.sin(k * 2.3) * 0.04, k * (SHEET_H + 0.022), STACK[1] + Math.cos(k * 1.7) * 0.04, -0.22 + Math.sin(k * 1.3) * 0.08],
};

export type CoverLabels = {
  deadline: RefObject<HTMLDivElement | null>;
  balance: RefObject<HTMLDivElement | null>;
  balanceText: RefObject<HTMLSpanElement | null>;
  burn: RefObject<HTMLDivElement | null>;
  tender: RefObject<HTMLDivElement | null>;
};

function Rig({ phone, pointer }: { phone: boolean; pointer: RefObject<{ x: number; y: number }> }) {
  const { camera, size, gl, scene } = useThree();
  useEffect(() => { scene.environment = studioEnv(gl); scene.environmentIntensity = 0.95; }, [gl, scene]);
  const center = useMemo(() => new THREE.Vector3(0.85, 1.9, 0), []);
  const sm = useRef({ x: 0, y: 0 });
  useFrame(() => {
    const cam = camera as THREE.PerspectiveCamera;
    const W = size.width, H = size.height, aspect = W / H;
    const t = performance.now() / 1000;
    sm.current.x += (pointer.current.x - sm.current.x) * 0.04;
    sm.current.y += (pointer.current.y - sm.current.y) * 0.04;
    const yaw = 0.26 + Math.sin(t * 0.11) * 0.12 + sm.current.x * 0.1;
    const pitch = 0.42 + Math.sin(t * 0.07) * 0.03 - sm.current.y * 0.05;
    const box = phone ? { w: 0.8, h: 0.3, cx: 0.44, cy: 0.6 } : { w: 0.46, h: 0.66, cx: 0.66, cy: 0.42 };
    const d = fitDistance(5.0 / box.w, 5.0 / box.h, cam.fov, aspect) * 1.02;
    cam.position.set(center.x + Math.sin(yaw) * d * Math.cos(pitch), center.y + Math.sin(pitch) * d, center.z + Math.cos(yaw) * d * Math.cos(pitch));
    cam.lookAt(center);
    cam.setViewOffset(W, H, W * (0.5 - box.cx), H * (0.5 - box.cy), W, H);
  });
  return null;
}

function Scene({ phone, labels, onPhase, pointer, playing }: { phone: boolean; labels: CoverLabels; onPhase: (p: CoverPhase) => void; pointer: RefObject<{ x: number; y: number }>; playing: boolean }) {
  const info = useRef<PotInfo>({ t: 0, level: 1, red: 0, landed: 0 });
  const t0 = useMemo(() => performance.now() - 2600, []);
  const phase = useRef<CoverPhase>("DRAINING");
  const onFrame = (i: PotInfo) => {
    info.current = i;
    const p: CoverPhase = i.red > 0.5 ? "EMPTY" : i.t < COVER_PLAN.drainStart ? "FILLING" : "DRAINING";
    if (p !== phase.current) { phase.current = p; onPhase(p); }
    const bt = labels.balanceText.current;
    if (bt) {
      const txt = i.red > 0.5 ? "⊘ Empty · stop bidding" : `Balance €${(71.4 * i.level).toFixed(1)}M`;
      if (bt.textContent !== txt) bt.textContent = txt;
      const host = labels.balance.current;
      if (host) host.dataset.tone = i.red > 0.5 ? "stop" : "ink";
    }
  };
  const surfaceY = () => 0.16 + Math.max(0.03, info.current.level) * (JAR.fillTop - 0.16);
  const draining = () => info.current.t > COVER_PLAN.drainStart + 0.4 && info.current.t < COVER_PLAN.drainStart + COVER_PLAN.drainDur;
  const top = () => COVER_PLAN.target(Math.max(0, info.current.landed - 1))[1];
  return (
    <>
      <Rig phone={phone} pointer={pointer} />
      <ambientLight intensity={0.35} />
      <directionalLight position={[3, 6, 4]} intensity={1.6} />
      <directionalLight position={[-4, 3, -2]} intensity={0.5} />
      <Pot3D plan={COVER_PLAN} active={playing} t0={t0} onFrame={onFrame} />
      <Anchor el={labels.deadline} at={(v) => v.set(0.88, JAR.top - 0.02, 0)} />
      <Anchor el={labels.balance} at={(v) => v.set(phone ? 1.0 : -1.12, info.current.red > 0.5 ? 0.18 : surfaceY(), phone ? 0.5 : 0)} />
      <Anchor el={labels.burn} at={(v) => v.set(1.55, JAR.top + 1.0, 0)} show={draining} />
      <Anchor el={labels.tender} at={(v) => v.set(STACK[0] + (phone ? 0 : 0.5), top() + (phone ? 0.25 : 0.02), STACK[1])} show={() => info.current.landed > 0 && info.current.t < COVER_PLAN.resetStart + 0.2} />
    </>
  );
}

/** The hero: one full-bleed WebGL canvas holding the money pot. */
export default function CoverScene({ phone, labels, onPhase, playing, fast }: { phone: boolean; labels: CoverLabels; onPhase: (p: CoverPhase) => void; playing: boolean; fast?: boolean }) {
  const pointer = useRef({ x: 0, y: 0 });
  useEffect(() => {
    const on = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      pointer.current.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.current.y = (e.clientY / window.innerHeight) * 2 - 1;
    };
    window.addEventListener("pointermove", on, { passive: true });
    return () => window.removeEventListener("pointermove", on);
  }, []);
  void fast;
  return (
    <Canvas
      className="!absolute inset-0"
      dpr={[1, phone ? 1.5 : 2]}
      gl={{ antialias: true, alpha: true, toneMapping: THREE.NeutralToneMapping, powerPreference: "high-performance" }}
      camera={{ fov: 30, near: 0.1, far: 100, position: [2, 4, 12] }}
      frameloop={playing ? "always" : "never"}
      style={{ pointerEvents: "none" }}
      aria-hidden="true"
    >
      <Scene phone={phone} labels={labels} onPhase={onPhase} pointer={pointer} playing={playing} />
    </Canvas>
  );
}
