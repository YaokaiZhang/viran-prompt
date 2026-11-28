"use client";
import { useEffect, useRef } from "react";
import { profile, LIP } from "@/lib/vessel";
import { clamp, easeDrain, easeInOut, easeOut, lerp } from "@/lib/motion";

/**
 * THE DRAINING VESSEL (3.2). One canvas: a lathe-turned jar of hairline rungs capped with live
 * ledger digits. It fills, drains through the spout as a green glyph stream that condenses into
 * tender sheets, goes red when empty, then refills. 12 s loop.
 */
export type Phase = "FILLING" | "DRAINING" | "EMPTY";

const LOOP = 12;
const INK = "#0A0A0A", GHOST = "#C9C9C9", LINE = "#E4E4E4", FILLED = "#BDBDBD";
const FLOW = "#0E8A57", FLOW_B = "#1DBF73", STOP = "#D23A1E", MUTE = "#8A8A8A";
const LEADS = ["+4 MO", "+6 MO", "+7 MO", "+9 MO", "+12 MO", "+15 MO", "+18 MO", "+21 MO"];
const SW = 56, SH = 72, MAX_SHEETS = 8;

type Particle = { born: number; idx: number; ch: string; jit: number };
type SheetS = { landAt: number; slot: number };

function levelAt(tau: number) {
  if (tau < 1.6) return 0.92 * easeOut(tau / 1.6);
  if (tau < 2.2) return 0.92;
  if (tau < 9.4) return 0.92 * (1 - easeDrain((tau - 2.2) / 7.2));
  return 0;
}
export function phaseAt(tau: number): Phase {
  if (tau < 2.2) return "FILLING";
  if (tau < 9.4) return "DRAINING";
  if (tau < 10.8) return "EMPTY";
  return "FILLING";
}

export function VesselCanvas({
  active,
  fast,
  reduced,
  onPhase,
  className = "",
}: {
  active: boolean;
  fast: boolean;
  reduced: boolean;
  onPhase?: (p: Phase) => void;
  className?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const fastRef = useRef(fast);
  const phaseCb = useRef(onPhase);
  useEffect(() => { fastRef.current = fast; }, [fast]);
  useEffect(() => { phaseCb.current = onPhase; }, [onPhase]);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const mono = getComputedStyle(document.documentElement).getPropertyValue("--font-mono-face").trim() || "ui-monospace, monospace";
    let cw = 0, ch = 0, phone = false, N = 56;
    let left: string[] = [], right: string[] = [], nextRoll: number[] = [];
    const digit = () => String(Math.floor(Math.random() * 10));
    const initGlyphs = () => {
      left = Array.from({ length: N }, digit);
      right = Array.from({ length: N }, (_, i) => (i % 4 === 0 ? "€" : digit()));
      nextRoll = Array.from({ length: N }, () => 1.8 + Math.random() * 1.2);
    };

    let hatch: CanvasPattern | null = null;
    const makeHatch = () => {
      const c = document.createElement("canvas");
      c.width = c.height = 6;
      const g = c.getContext("2d")!;
      g.strokeStyle = STOP;
      g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(-1, 7); g.lineTo(7, -1); g.moveTo(-1, 1); g.lineTo(1, -1); g.moveTo(5, 7); g.lineTo(7, 5); g.stroke();
      hatch = ctx.createPattern(c, "repeat");
    };

    const resize = () => {
      const r = canvas.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      cw = Math.max(1, r.width); ch = Math.max(1, r.height);
      canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const wasPhone = phone;
      phone = cw < 640;
      const n = phone ? 36 : 56;
      if (n !== N || wasPhone !== phone || left.length === 0) { N = n; initGlyphs(); }
      makeHatch();
    };

    // Geometry (canvas units). The vessel sits left-of-centre so the sheet stack and callouts have room.
    const geo = () => {
      const H = ch;
      const cx = phone ? cw * 0.42 : cw * 0.42;
      const W = phone ? cw * 0.62 : Math.min(cw * 0.78, H * 0.62);
      const y0 = 0.06 * H, y1 = 0.78 * H;
      return { H, cx, W, y0, y1 };
    };

    // ---- simulation state ----
    let tau = reduced ? 0 : 1.6; // first frame: full vessel at 92%
    let clock = 0, phi = 0;
    let particles: Particle[] = [];
    let sheets: SheetS[] = [];
    let spawned = 0;
    let lastPhase: Phase | null = null;
    const interval = () => (phone ? 0.12 : 0.06);
    const perSheet = () => (phone ? 9 : 18);

    const resetLoop = () => { particles = []; sheets = []; spawned = 0; };

    const slotPos = (k: number) => {
      const { cx, W, y1 } = geo();
      const sw = phone ? 40 : SW, sh = phone ? 52 : SH;
      return { x: cx + (phone ? 0.5 : 0.42) * W + k * 6, y: y1 - sh - k * 10, w: sw, h: sh };
    };

    const draw = (staticLevel?: number) => {
      const { H, cx, W, y0, y1 } = geo();
      ctx.clearRect(0, 0, cw, ch);
      const level = staticLevel ?? levelAt(tau);
      const empty = staticLevel === undefined && tau >= 9.4;
      // red strength during empty, fading after 10.8
      const red = !empty ? 0 : tau < 10.8 ? 1 : 1 - clamp((tau - 10.8) / 0.42);
      const glyphAlpha = phone ? 0.6 : 1;

      // rungs
      let surface = -1;
      for (let i = 0; i < N; i++) {
        const t = i / (N - 1);
        if (level > 0.001 && 1 - t <= level) { surface = i; break; }
      }
      for (let i = 0; i < N; i++) {
        const t = i / (N - 1);
        const y = y0 + t * (y1 - y0);
        const r = (profile(t) * W) / 2;
        const s1 = Math.sin(phi + t * 5);
        const xl = cx - r * (0.92 + 0.08 * s1);
        const xr = cx + r * (0.92 - 0.08 * s1);
        const filled = surface >= 0 && i >= surface;
        const isRed = red > 0 && i >= N - 4;
        ctx.globalAlpha = 1;
        ctx.lineWidth = 1;
        ctx.strokeStyle = i === surface ? INK : filled ? FILLED : LINE;
        if (isRed) { ctx.strokeStyle = STOP; ctx.globalAlpha = Math.max(0.25, red); }
        ctx.beginPath(); ctx.moveTo(xl, y + 0.5); ctx.lineTo(xr, y + 0.5); ctx.stroke();
        // glyphs: front 11px full, back 9px 45%
        const leftBack = s1 < 0;
        for (const side of [0, 1]) {
          const back = side === 0 ? leftBack : !leftBack;
          const size = back ? 9 : 11;
          ctx.font = `${back ? 400 : 500} ${size}px ${mono}`;
          ctx.textBaseline = "middle";
          ctx.textAlign = side === 0 ? "right" : "left";
          let col = filled ? INK : GHOST;
          if (isRed) col = STOP;
          ctx.fillStyle = col;
          ctx.globalAlpha = (back ? 0.45 : 1) * glyphAlpha * (isRed ? Math.max(0.3, red) : 1);
          ctx.fillText(side === 0 ? left[i] : right[i], side === 0 ? xl - 5 : xr + 5, y + 0.5);
        }
      }
      ctx.globalAlpha = 1;
      // lip: a 1px ink line at t = 0
      ctx.strokeStyle = INK; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(cx - (LIP * W) / 2, y0 - 6.5); ctx.lineTo(cx + (LIP * W) / 2, y0 - 6.5); ctx.stroke();

      // spout
      const rs = (profile(1) * W) / 2;
      const spoutTop = y1 + 4, spoutH = 0.035 * H;
      if (red > 0 && hatch) {
        ctx.globalAlpha = red;
        ctx.fillStyle = hatch;
        ctx.fillRect(cx - rs - 2, spoutTop, rs * 2 + 4, spoutH);
        ctx.strokeStyle = STOP;
        ctx.strokeRect(cx - rs - 2 + 0.5, spoutTop + 0.5, rs * 2 + 3, spoutH);
        ctx.globalAlpha = 1;
      } else {
        ctx.strokeStyle = LINE;
        ctx.strokeRect(cx - rs - 2 + 0.5, spoutTop + 0.5, rs * 2 + 3, spoutH);
      }

      // surface callout: BALANCE €71.4M (rolls down live), leader to the left
      const meta = (txt: string, x: number, y: number, align: CanvasTextAlign, color = INK, alpha = 1) => {
        ctx.globalAlpha = alpha;
        ctx.font = `400 11px ${mono}`;
        ctx.textAlign = align;
        ctx.textBaseline = "middle";
        ctx.fillStyle = color;
        // tracking 0.12em approximated by letterSpacing when supported
        (ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = "1.3px";
        ctx.fillText(txt, x, y);
        (ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = "0px";
        ctx.globalAlpha = 1;
      };
      const leader = (x1: number, y: number, x2: number, alpha = 1, color = INK) => {
        ctx.globalAlpha = alpha; ctx.strokeStyle = color; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(x1, y + 0.5); ctx.lineTo(x2, y + 0.5); ctx.stroke(); ctx.globalAlpha = 1;
      };
      const calloutX = phone ? cx - W * 0.42 : cx - W * 0.36 - 28;
      if (surface >= 0) {
        const t = surface / (N - 1);
        const y = y0 + t * (y1 - y0);
        const r = (profile(t) * W) / 2;
        const xl = cx - r - 16;
        leader(xl, y, calloutX + 6);
        ctx.strokeStyle = INK; ctx.beginPath(); ctx.moveTo(xl, y - 3); ctx.lineTo(xl, y + 4); ctx.stroke();
        if (!phone) meta(`BALANCE €${((71.4 * level) / 0.92).toFixed(1)}M`, calloutX, y, "right");
        else meta(`€${((71.4 * level) / 0.92).toFixed(1)}M`, calloutX + 2, y - 10, "left");
      }
      // pinned callouts (appear at 0.6 s and 0.9 s after mount, fade 420 ms)
      if (!phone) {
        const a1 = staticLevel !== undefined ? 1 : clamp((clock - 0.6) / 0.42);
        const a2 = staticLevel !== undefined ? 1 : clamp((clock - 0.9) / 0.42);
        const tn = 0.04, yn = y0 + tn * (y1 - y0), rn = (profile(tn) * W) / 2;
        const rightX = cx + W * 0.4 + 24;
        leader(cx + rn + 18, yn, rightX - 6, a1 * 0.9);
        meta(`DEADLINE 31 AUG 2026`, rightX, yn, "left", INK, a1);
        const tb = 0.45, yb = y0 + tb * (y1 - y0), rb = (profile(tb) * W) / 2;
        leader(cx + rb + 18, yb, rightX - 6, a2 * 0.9);
        meta(`BURN €2.1M / WK`, rightX, yb, "left", INK, a2);
      }

      // "+ COMMITMENT SIGNED" during fill
      if (staticLevel === undefined && (tau < 1.6 || tau > 11.2)) {
        const a = tau > 11.2 ? clamp((tau - 11.2) / 0.3) : tau < 1.3 ? 1 : 1 - (tau - 1.3) / 0.3;
        if (phone) meta("+ COMMITMENT SIGNED", cx, y0 - 22, "center", FLOW, a);
        else {
          const lx = cx - (LIP * W) / 2 - 16;
          leader(lx - 24, y0 - 7, lx, a, FLOW);
          meta("+ COMMITMENT SIGNED", lx - 30, y0 - 7, "right", FLOW, a);
        }
      }

      // sheets
      const fadeOut = staticLevel === undefined && tau >= 10.8 ? clamp((tau - 10.8) / 0.42) : 0;
      sheets.forEach((s) => {
        const age = staticLevel !== undefined ? 9 : tau - s.landAt;
        if (age < 0) return;
        const p0 = slotPos(s.slot);
        const x = p0.x + 24 * easeOut(fadeOut), y = p0.y;
        const w = p0.w, h = p0.h;
        const a = 1 - fadeOut;
        const u1 = clamp(age / 0.42), u2 = clamp((age - 0.42) / 0.24), u3 = clamp((age - 0.66) / 0.24);
        ctx.globalAlpha = a;
        ctx.fillStyle = "#fff";
        ctx.fillRect(x, y, w, h);
        const per = 2 * (w + h);
        ctx.setLineDash([per, per]);
        ctx.lineDashOffset = per * (1 - u1);
        ctx.strokeStyle = u3 >= 1 ? INK : u3 > 0 ? mix(FLOW, INK, u3) : FLOW;
        ctx.lineWidth = 1.25;
        ctx.strokeRect(x + 0.5, y + 0.5, w, h);
        ctx.setLineDash([]);
        ctx.lineWidth = 1;
        [0.6, 0.4, 0.7].forEach((f, j) => {
          if (u2 <= 0) return;
          const ly = y + h * (0.27 + j * 0.2);
          ctx.beginPath(); ctx.moveTo(x + w * 0.18, ly + 0.5); ctx.lineTo(x + w * 0.18 + w * 0.64 * f * u2, ly + 0.5); ctx.stroke();
        });
        ctx.globalAlpha = 1;
        // tag beside the top sheet only (keeps the stack quiet)
        const top = sheets.filter((q) => (staticLevel !== undefined ? true : tau >= q.landAt)).length - 1;
        if (s.slot === top) {
          if (phone) meta(LEADS[s.slot], x + w / 2, y - 12, "center", MUTE, a * clamp(age / 0.3));
          else meta(`TENDER ~ ${LEADS[s.slot]}`, x + w + 12, y + 12, "left", MUTE, a * clamp(age / 0.3));
        }
      });

      // particles
      if (staticLevel === undefined) {
        const posAt = (pt: Particle, age: number) => {
          const u = clamp(age / 1.1);
          const e = easeInOut(u);
          const sx = cx + pt.jit, sy = spoutTop + spoutH;
          const fall = 0.06 * H;
          const slot = Math.floor(pt.idx / perSheet());
          const target = slotPos(Math.min(MAX_SHEETS - 1, slot));
          if (e < 0.25) return { x: sx, y: sy + fall * (e / 0.25), u };
          const k = (e - 0.25) / 0.75;
          const p0x = sx, p0y = sy + fall;
          const c1x = cx + 0.25 * W, c1y = y1 + 0.1 * H + fall;
          const p2x = target.x + target.w / 2, p2y = target.y + 10;
          return {
            x: (1 - k) ** 2 * p0x + 2 * (1 - k) * k * c1x + k * k * p2x,
            y: (1 - k) ** 2 * p0y + 2 * (1 - k) * k * c1y + k * k * p2y,
            u,
          };
        };
        ctx.font = `500 11px ${mono}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = FLOW_B;
        particles.forEach((pt) => {
          const age = tau - pt.born;
          const head = posAt(pt, age);
          const fade = head.u > 0.85 ? 1 - (head.u - 0.85) / 0.15 : 1;
          // two-glyph ghost trail
          [[0.08, 0.15], [0.04, 0.35]].forEach(([lag, op]) => {
            if (age - lag <= 0) return;
            const t = posAt(pt, age - lag);
            ctx.globalAlpha = op * fade;
            ctx.fillText(pt.ch, t.x, t.y);
          });
          ctx.globalAlpha = fade;
          ctx.fillText(pt.ch, head.x, head.y);
        });
        ctx.globalAlpha = 1;
      }

      // empty stamp
      if (red > 0) {
        meta("⊘ POT EMPTY — STOP BIDDING", cx, spoutTop + spoutH + 22, "center", STOP, red);
      }
    };

    // ---- loop ----
    let raf = 0, last = 0;
    const step = (now: number) => {
      raf = requestAnimationFrame(step);
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
      last = now;
      const speed = fastRef.current ? 1.5 : 1;
      clock += dt;
      phi += 0.35 * dt;
      tau += dt * speed;
      if (tau >= LOOP) { tau -= LOOP; resetLoop(); }
      // glyph re-roll, staggered 1.8-3 s
      for (let i = 0; i < N; i++) {
        if (clock >= nextRoll[i]) {
          left[i] = digit();
          if (i % 4 !== 0) right[i] = digit();
          nextRoll[i] = clock + 1.8 + Math.random() * 1.2;
        }
      }
      // spawn
      if (tau >= 2.2 && tau < 9.4) {
        const due = Math.floor((tau - 2.2) / interval()) + 1;
        while (spawned < due && particles.length < 120) {
          const born = 2.2 + spawned * interval();
          particles.push({ born, idx: spawned, ch: Math.random() < 0.25 ? "€" : digit(), jit: (Math.random() - 0.5) * 6 });
          spawned++;
          if (spawned % perSheet() === 0) {
            const slot = spawned / perSheet() - 1;
            if (slot < MAX_SHEETS) sheets.push({ landAt: born + 1.1, slot });
          }
        }
      }
      particles = particles.filter((p) => tau - p.born < 1.1);
      const ph = phaseAt(tau);
      if (ph !== lastPhase) { lastPhase = ph; phaseCb.current?.(ph); }
      draw();
    };

    resize();
    let ro: ResizeObserver | null = null;
    if (reduced) {
      // static frame: 60% fill, 2 landed sheets, callouts
      sheets = [{ landAt: 0, slot: 0 }, { landAt: 0, slot: 1 }];
      draw(0.6);
      ro = new ResizeObserver(() => { resize(); draw(0.6); });
      ro.observe(canvas);
      phaseCb.current?.("DRAINING");
      return () => ro?.disconnect();
    }
    // Pre-seed: the first frame is the full vessel with one landed sheet hint-free.
    draw();
    ro = new ResizeObserver(() => { resize(); draw(); });
    ro.observe(canvas);

    const start = () => { if (!raf && active && !document.hidden) { last = 0; raf = requestAnimationFrame(step); } };
    const stop = () => { cancelAnimationFrame(raf); raf = 0; };
    const onVis = () => (document.hidden ? stop() : start());
    document.addEventListener("visibilitychange", onVis);
    start();
    return () => { stop(); ro?.disconnect(); document.removeEventListener("visibilitychange", onVis); };
  }, [active, reduced]);

  return <canvas ref={ref} aria-hidden="true" className={className} />;
}

function mix(a: string, b: string, t: number) {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  const c = pa.map((v, i) => Math.round(lerp(v, pb[i], t)));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}
