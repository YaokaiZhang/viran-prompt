"use client";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

/** Shared geometry, materials and textures for every 3D scene (one copy per page). */

export const PAL = {
  ink: "#0A0A0A",
  flow: "#0E8A57",
  flowB: "#1DBF73",
  stop: "#D23A1E",
  silver: "#cfd4d8",
  steel: "#9aa1a6",
  coal: "#2b2d2f",
};

export const COIN_R = 0.2;
export const COIN_H = 0.052;
export const SHEET_W = 1.0;
export const SHEET_D = 1.34;
export const SHEET_H = 0.02;

/* ------------------------------------------------------------ deterministic rng */
export function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ------------------------------------------------------------ easing */
export const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const seg = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
export const smooth = (t: number) => t * t * (3 - 2 * t);
export const easeOutCubic = (t: number) => 1 - (1 - t) ** 3;
export const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
export const easeOutBack = (t: number) => { const c1 = 1.5, c3 = c1 + 1; return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2; };

/* ------------------------------------------------------------ fonts for canvas textures */
function monoFamily() {
  if (typeof document === "undefined") return "monospace";
  const v = getComputedStyle(document.documentElement).getPropertyValue("--font-mono-face").trim();
  return v ? `${v}, monospace` : "monospace";
}
function displayFamily() {
  if (typeof document === "undefined") return "sans-serif";
  const v = getComputedStyle(document.documentElement).getPropertyValue("--font-display-face").trim();
  return v ? `${v}, sans-serif` : "sans-serif";
}

/* ------------------------------------------------------------ textures */
function canvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return [c, c.getContext("2d")!] as const;
}

function drawCoinFace(ctx: CanvasRenderingContext2D, S: number, bump: boolean) {
  const c = S / 2;
  ctx.fillStyle = bump ? "#000" : "#fff";
  ctx.fillRect(0, 0, S, S);
  const ink = bump ? "#fff" : "#8f9396";
  ctx.strokeStyle = ink;
  ctx.fillStyle = ink;
  ctx.lineWidth = S * 0.035;
  ctx.beginPath(); ctx.arc(c, c, S * 0.46, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = S * 0.008;
  ctx.beginPath(); ctx.arc(c, c, S * 0.4, 0, Math.PI * 2); ctx.stroke();
  // ring of 12 dots
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath(); ctx.arc(c + Math.cos(a) * S * 0.33, c + Math.sin(a) * S * 0.33, S * 0.016, 0, Math.PI * 2); ctx.fill();
  }
  ctx.font = `600 ${Math.round(S * 0.36)}px ${displayFamily()}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("€", c - S * 0.01, c + S * 0.02);
}

function drawTender(ctx: CanvasRenderingContext2D, W: number, H: number, label: string, stop = false) {
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);
  const m = W * 0.08;
  // ink header band: makes a white sheet read on a white page
  ctx.fillStyle = PAL.ink;
  ctx.fillRect(0, 0, W, H * 0.17);
  ctx.fillStyle = stop ? PAL.stop : PAL.flowB;
  ctx.fillRect(m, H * 0.055, H * 0.06, H * 0.06);
  ctx.fillStyle = "#ffffff";
  ctx.font = `600 ${Math.round(W * 0.1)}px ${monoFamily()}`;
  ctx.textBaseline = "middle";
  ctx.fillText(label, m + H * 0.09, H * 0.088);
  ctx.fillStyle = "#8a8a8a";
  ctx.font = `500 ${Math.round(W * 0.05)}px ${monoFamily()}`;
  ctx.fillText("2026/S · CONTRACT NOTICE", m, H * 0.23);
  const ws = [0.92, 0.7, 0.84, 0.6, 0.88, 0.74, 0.5, 0.82, 0.66, 0.9];
  ws.forEach((w, i) => {
    ctx.fillStyle = i % 4 === 0 ? "#6f6f6f" : "#c4c4c4";
    ctx.fillRect(m, H * 0.3 + i * H * 0.062, (W - 2 * m) * w, H * 0.018);
  });
  ctx.strokeStyle = "#8f9396";
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, W - 8, H - 8);
}

function drawHatchRect(ctx: CanvasRenderingContext2D, S: number) {
  ctx.fillStyle = "rgba(210,58,30,0.10)";
  ctx.fillRect(0, 0, S, S);
  ctx.strokeStyle = PAL.stop;
  ctx.lineWidth = S * 0.09;
  for (let x = -S; x <= 2 * S; x += S / 2) { ctx.beginPath(); ctx.moveTo(x, S); ctx.lineTo(x + S, 0); ctx.stroke(); }
}

function drawHatch(ctx: CanvasRenderingContext2D, S: number) {
  ctx.clearRect(0, 0, S, S);
  ctx.save();
  ctx.beginPath(); ctx.arc(S / 2, S / 2, S / 2 - 2, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = "rgba(210,58,30,0.08)";
  ctx.fillRect(0, 0, S, S);
  ctx.strokeStyle = PAL.stop;
  ctx.lineWidth = S * 0.012;
  for (let x = -S; x < 2 * S; x += S * 0.05) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + S, S); ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = PAL.stop;
  ctx.lineWidth = S * 0.02;
  ctx.beginPath(); ctx.arc(S / 2, S / 2, S / 2 - S * 0.02, 0, Math.PI * 2); ctx.stroke();
}

function drawHatchDisc(ctx: CanvasRenderingContext2D, S: number) {
  ctx.clearRect(0, 0, S, S);
  ctx.save();
  ctx.beginPath(); ctx.arc(S / 2, S / 2, S / 2 - 1, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = "#fbe9e5";
  ctx.fillRect(0, 0, S, S);
  ctx.strokeStyle = PAL.stop;
  ctx.lineWidth = S * 0.07;
  for (let x = -S; x < 2 * S; x += S * 0.2) { ctx.beginPath(); ctx.moveTo(x, S); ctx.lineTo(x + S, 0); ctx.stroke(); }
  ctx.restore();
  ctx.strokeStyle = PAL.stop;
  ctx.lineWidth = S * 0.07;
  ctx.beginPath(); ctx.arc(S / 2, S / 2, S / 2 - S * 0.05, 0, Math.PI * 2); ctx.stroke();
}

function drawBlob(ctx: CanvasRenderingContext2D, S: number) {
  const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, "rgba(0,0,0,0.55)");
  g.addColorStop(0.35, "rgba(0,0,0,0.28)");
  g.addColorStop(0.7, "rgba(0,0,0,0.07)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
}

function drawReed(ctx: CanvasRenderingContext2D, W: number, H: number) {
  for (let x = 0; x < W; x += 4) {
    ctx.fillStyle = x % 8 === 0 ? "#fff" : "#000";
    ctx.fillRect(x, 0, 4, H);
  }
}

/* ------------------------------------------------------------ the shared kit */
export type Kit = ReturnType<typeof build>;
let KIT: Kit | null = null;

function tex(c: HTMLCanvasElement, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function build() {
  // coins
  const coinGeo = new THREE.CylinderGeometry(COIN_R, COIN_R, COIN_H, 40, 1, false);
  const [fc, fctx] = canvas(256, 256); drawCoinFace(fctx, 256, false);
  const [bc, bctx] = canvas(256, 256); drawCoinFace(bctx, 256, true);
  const [rc, rctx] = canvas(256, 8); drawReed(rctx, 256, 8);
  const faceMap = tex(fc), faceBump = tex(bc, false), reed = tex(rc, false);
  reed.wrapS = THREE.RepeatWrapping; reed.repeat.set(2, 1);
  const coinSide = new THREE.MeshStandardMaterial({ color: "#ffffff", metalness: 1, roughness: 0.3, bumpMap: reed, bumpScale: 1.2 });
  const coinFace = new THREE.MeshStandardMaterial({ color: "#ffffff", metalness: 1, roughness: 0.36, map: faceMap, bumpMap: faceBump, bumpScale: 2.2 });
  const coinMats = [coinSide, coinFace, coinFace];

  // tender sheets
  const sheetGeo = new THREE.BoxGeometry(SHEET_W, SHEET_H, SHEET_D);
  const [tc, tctx] = canvas(512, 686); drawTender(tctx, 512, 686, "TENDER");
  const tenderMap = tex(tc);
  const paper = new THREE.MeshStandardMaterial({ color: "#9ea4a8", roughness: 0.9, metalness: 0 });
  const paperTop = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.7, metalness: 0, map: tenderMap });
  const sheetMats = [paper, paper, paperTop, paper, paper, paper];

  // hatch disk (empty pot)
  const [hc, hctx] = canvas(512, 512); drawHatch(hctx, 512);
  const hatchMap = tex(hc);
  const [hd, hdctx] = canvas(128, 128); drawHatchDisc(hdctx, 128);
  const hatchDisc = tex(hd);
  const [hr, hrctx] = canvas(64, 64); drawHatchRect(hrctx, 64);
  const hatchRect = tex(hr);
  hatchRect.wrapS = hatchRect.wrapT = THREE.RepeatWrapping;
  // soft contact shadow
  const [sc, sctx] = canvas(128, 128); drawBlob(sctx, 128);
  const blobMap = tex(sc);

  const redraw = () => {
    fctx.clearRect(0, 0, 256, 256); drawCoinFace(fctx, 256, false); faceMap.needsUpdate = true;
    bctx.clearRect(0, 0, 256, 256); drawCoinFace(bctx, 256, true); faceBump.needsUpdate = true;
    drawTender(tctx, 512, 686, "TENDER"); tenderMap.needsUpdate = true;
  };
  if (typeof document !== "undefined" && document.fonts) document.fonts.ready.then(redraw).catch(() => {});

  return { coinGeo, coinMats, sheetGeo, sheetMats, hatchMap, hatchRect, hatchDisc, blobMap };
}

export function kit() {
  if (!KIT) KIT = build();
  return KIT;
}

/* ------------------------------------------------------------ studio environment (no network) */
const ENV = new WeakMap<THREE.WebGLRenderer, THREE.Texture>();
export function studioEnv(gl: THREE.WebGLRenderer) {
  let t = ENV.get(gl);
  if (!t) {
    const pm = new THREE.PMREMGenerator(gl);
    t = pm.fromScene(new RoomEnvironment(), 0.035).texture;
    pm.dispose();
    ENV.set(gl, t);
  }
  return t;
}

/* ------------------------------------------------------------ glass (fresnel edges + studio streaks) */
const GLASS_V = /* glsl */ `
varying vec3 vN; varying vec3 vW; varying vec3 vNv;
void main(){
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vW = wp.xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  vNv = normalize(normalMatrix * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
const GLASS_F = /* glsl */ `
uniform vec3 uTint; uniform vec3 uEdge; uniform vec3 uRedC; uniform float uOpacity; uniform float uRed; uniform float uEdgePow;
varying vec3 vN; varying vec3 vW; varying vec3 vNv;
void main(){
  vec3 n = normalize(vN); vec3 nv = normalize(vNv);
  if (!gl_FrontFacing) { n = -n; nv = -nv; }
  vec3 v = normalize(cameraPosition - vW);
  float ndv = abs(dot(n, v));
  float fr = pow(1.0 - ndv, uEdgePow);
  float s1 = smoothstep(0.42, 0.50, nv.x) * (1.0 - smoothstep(0.58, 0.70, nv.x));
  float s2 = smoothstep(-0.86, -0.80, nv.x) * (1.0 - smoothstep(-0.76, -0.70, nv.x));
  float top = smoothstep(0.55, 0.9, nv.y);
  vec3 edge = mix(uEdge, uRedC, uRed);
  vec3 col = mix(uTint, edge, fr);
  float a = (0.03 + 0.7 * fr) * uOpacity;
  float hl = s1 * 0.85 + s2 * 0.5 + top * 0.25;
  col = mix(col, vec3(1.0), clamp(hl, 0.0, 1.0));
  a = max(a, hl * 0.7 * uOpacity);
  gl_FragColor = vec4(col, a);
}`;

export function glassMaterial(side: THREE.Side, opacity = 1, edgePow = 2.4) {
  return new THREE.ShaderMaterial({
    vertexShader: GLASS_V,
    fragmentShader: GLASS_F,
    transparent: true,
    depthWrite: false,
    side,
    uniforms: {
      uTint: { value: new THREE.Color("#f4f8f6") },
      uEdge: { value: new THREE.Color("#3f4d47") },
      uRedC: { value: new THREE.Color(PAL.stop) },
      uOpacity: { value: opacity },
      uRed: { value: 0 },
      uEdgePow: { value: edgePow },
    },
  });
}

/* ------------------------------------------------------------ the jar profile */
export const JAR = { r: 1.12, inner: 1.02, shoulder: 2.4, neck: 0.86, top: 3.12, fillTop: 2.28 };
export function jarProfile() {
  const pts: [number, number][] = [
    [0, 0], [0.96, 0], [1.05, 0.025], [1.1, 0.1], [1.12, 0.26], [1.12, 2.22], [1.11, 2.36], [1.06, 2.5], [0.98, 2.6], [0.9, 2.68], [0.87, 2.74], [0.86, 2.8], [0.86, JAR.top],
  ];
  return pts.map(([x, y]) => new THREE.Vector2(x, y));
}

/* ------------------------------------------------------------ coin heap inside the jar */
export type Heap = { n: number; pos: Float32Array; rot: Float32Array; color: Float32Array };
const HEAPS = new Map<string, Heap>();
/**
 * Drops coins one by one into a cylinder (radius R) and lets each settle on a height field:
 * a natural, slightly lumpy pile. Sorted bottom-up so "level" = share of coins kept.
 */
export function heap(seed = 7, R = 0.84, top = JAR.fillTop, max = 760, mix = { ink: 0.22, green: 0.1 }): Heap {
  const key = `${seed}:${R}:${top}:${max}`;
  const hit = HEAPS.get(key);
  if (hit) return hit;
  const rand = rng(seed);
  const G = 56, ext = R + COIN_R;
  const hf = new Float32Array(G * G).fill(0.11);
  const ix = (x: number) => Math.max(0, Math.min(G - 1, Math.round(((x + ext) / (2 * ext)) * (G - 1))));
  const at = (x: number, z: number) => hf[ix(z) * G + ix(x)];
  const items: { x: number; y: number; z: number; rx: number; rz: number; ry: number; c: number }[] = [];
  const cell = (2 * ext) / (G - 1);
  const rr = Math.ceil(COIN_R / cell);
  while (items.length < max) {
    let best: [number, number, number] | null = null;
    for (let k = 0; k < 10; k++) {
      const a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * R;
      const x = Math.cos(a) * d, z = Math.sin(a) * d;
      let h = 0;
      for (let i = -rr; i <= rr; i++) for (let j = -rr; j <= rr; j++) {
        if (i * i + j * j > rr * rr) continue;
        h = Math.max(h, at(x + i * cell, z + j * cell));
      }
      if (!best || h < best[2]) best = [x, z, h];
    }
    const [x, z, h] = best!;
    const d = 0.16;
    const sx = (at(x + d, z) - at(x - d, z)) / (2 * d), sz = (at(x, z + d) - at(x, z - d)) / (2 * d);
    const rz = Math.max(-0.55, Math.min(0.55, -Math.atan(sx) + (rand() - 0.5) * 0.4));
    const rx = Math.max(-0.55, Math.min(0.55, Math.atan(sz) + (rand() - 0.5) * 0.4));
    const y = h + COIN_H * 0.5 + 0.004;
    if (y > top) break;
    for (let i = -rr; i <= rr; i++) for (let j = -rr; j <= rr; j++) {
      if (i * i + j * j > rr * rr) continue;
      const gi = ix(z + j * cell) * G + ix(x + i * cell);
      hf[gi] = Math.max(hf[gi], y + COIN_H * 0.42);
    }
    const r = rand();
    items.push({ x, y, z, rx, rz, ry: rand() * Math.PI * 2, c: r < mix.green ? 2 : r < mix.green + mix.ink ? 1 : 0 });
  }
  items.sort((a, b) => a.y - b.y);
  const n = items.length;
  const pos = new Float32Array(n * 3), rot = new Float32Array(n * 3), color = new Float32Array(n * 3);
  const cols = [new THREE.Color(PAL.silver), new THREE.Color(PAL.coal), new THREE.Color(PAL.flowB)];
  items.forEach((it, i) => {
    pos.set([it.x, it.y, it.z], i * 3);
    rot.set([it.rx, it.ry, it.rz], i * 3);
    const c = cols[it.c];
    color.set([c.r, c.g, c.b], i * 3);
  });
  const h: Heap = { n, pos, rot, color };
  HEAPS.set(key, h);
  return h;
}

/* ------------------------------------------------------------ helpers */
export function hasWebGL() {
  if (typeof document === "undefined") return false;
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

/** Distance so that a box (w x h world units, centred) fits a perspective camera of given fov/aspect. */
export function fitDistance(w: number, h: number, fovDeg: number, aspect: number) {
  const t = Math.tan((fovDeg * Math.PI) / 360);
  return Math.max(h / 2 / t, w / 2 / (t * aspect));
}

export const cubic = (a: number, b: number, c: number, d: number, t: number) => {
  const u = 1 - t;
  return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d;
};
