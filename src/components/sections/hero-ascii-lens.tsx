"use client";

import { useEffect, useRef } from "react";

/*
 * Decorative "backend" layer for the hero.
 *
 * The photo is the outcome. Where the pointer moves, the same photo shows
 * through as ASCII, sampled from the hero <img> with the same object-cover crop
 * so the characters line up with the picture underneath.
 *
 * How the trail stays smooth:
 *  1. A spring-driven "follower" chases the pointer, so jerky mouse input turns
 *     into a flowing curve.
 *  2. The follower's recent path is drawn as a thick ribbon that tapers and
 *     fades with age, into a small mask (one pixel per character cell).
 *  3. The mask is blurred, so the ribbon has soft edges, and the ASCII thins
 *     out towards those edges instead of stopping hard.
 *
 * When nobody has moved the pointer for a while, a virtual pointer sweeps a
 * sine wave across the photo through the same pipeline.
 *
 * It must be rendered inside the element that holds the hero <img> (it reads
 * the image and size from there) and listens for pointer events on the closest
 * <section>.
 */

const RAMP = " .:-=+</>*{}#%@";
const CELL_W = 8;
const CELL_H = 14;
const FONT =
  '600 12px ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace';

const TRAIL_MS = 1300; // how long a point of the trail lives
const IDLE_MS = 2200; // no pointer movement for this long starts the wave
const SWEEP_MS = 4600; // one wave sweep across the hero
const WAVE_TRAIL_MS = 2600; // the wave lingers longer than the pointer trail
const SWEEP_GAP_MS = 1100; // pause between sweeps
const MASK_MIN = 0.035;

type Point = { x: number; y: number; t: number; brk: boolean; w: number; life: number };

export function HeroAsciiLens() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const host = canvas?.parentElement;
    const section = canvas?.closest("section");
    const img = host?.querySelector("img");
    const ctx = canvas?.getContext("2d");
    if (!canvas || !host || !section || !img || !ctx) return;

    const sampler = document.createElement("canvas");
    const sctx = sampler.getContext("2d", { willReadFrequently: true });
    const maskCanvas = document.createElement("canvas");
    const mctx = maskCanvas.getContext("2d", { willReadFrequently: true });
    if (!sctx || !mctx) return;

    const reducedQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reduced = reducedQuery.matches;

    // ASCII grid, rebuilt on resize
    let cols = 0;
    let rows = 0;
    let chars = new Uint8Array(0);
    let colors: string[] = [];
    let mask = new Float32Array(0);
    let tmp = new Float32Array(0);
    let ready = false;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let brush = 110; // ribbon width at the head, in CSS px

    // Pointer, follower and trail
    let targetX = 0;
    let targetY = 0;
    let fx = 0;
    let fy = 0;
    let vx = 0;
    let vy = 0;
    let hasTarget = false;
    let jump = true; // next trail point starts a new ribbon
    let lastMove = performance.now();
    let sweepStart = -1;
    const trail: Point[] = [];

    let onScreen = true;
    let raf = 0;
    let buildTimer = 0;
    let wakeTimer = 0;
    let lastTime = 0;
    let disposed = false;

    function build() {
      const cw = host!.clientWidth;
      const ch = host!.clientHeight;
      const iw = img!.naturalWidth;
      const ih = img!.naturalHeight;
      if (!cw || !ch || !iw || !ih) return;

      width = cw;
      height = ch;
      cols = Math.ceil(cw / CELL_W);
      rows = Math.ceil(ch / CELL_H);

      // Same crop as `object-fit: cover; object-position: center`
      const scale = Math.max(cw / iw, ch / ih);
      const sx = (iw - cw / scale) / 2;
      const sy = (ih - ch / scale) / 2;
      sampler.width = cols;
      sampler.height = rows;
      sctx!.imageSmoothingEnabled = true;
      sctx!.imageSmoothingQuality = "high";
      sctx!.drawImage(
        img!,
        sx,
        sy,
        (cols * CELL_W) / scale,
        (rows * CELL_H) / scale,
        0,
        0,
        cols,
        rows
      );

      let data: Uint8ClampedArray;
      try {
        data = sctx!.getImageData(0, 0, cols, rows).data;
      } catch {
        return; // tainted canvas: leave the effect off
      }

      const count = cols * rows;
      const lum = new Float32Array(count);
      for (let i = 0; i < count; i++) {
        const o = i * 4;
        lum[i] = (0.2126 * data[o] + 0.7152 * data[o + 1] + 0.0722 * data[o + 2]) / 255;
      }
      // Normalise against the bright end of this (dark) photo
      const sorted = Float32Array.from(lum).sort();
      const white = Math.max(0.05, sorted[Math.floor(count * 0.97)]);

      chars = new Uint8Array(count);
      colors = new Array<string>(count);
      const last = RAMP.length - 1;
      for (let i = 0; i < count; i++) {
        const o = i * 4;
        const v = Math.pow(Math.min(1, lum[i] / white), 0.7);
        chars[i] = Math.max(1, Math.round(v * last));
        // Keep the photo's hue, lift it so the glyphs read on the dark cells
        const peak = Math.max(data[o], data[o + 1], data[o + 2], 1);
        const gain = (120 + 135 * v) / peak;
        const r = Math.min(255, Math.round(data[o] * gain));
        const g = Math.min(255, Math.round(data[o + 1] * gain));
        const b = Math.min(255, Math.round(data[o + 2] * gain));
        colors[i] = `rgb(${r},${g},${b})`;
      }
      mask = new Float32Array(count);
      tmp = new Float32Array(count);
      maskCanvas.width = cols;
      maskCanvas.height = rows;

      brush = Math.min(190, Math.max(100, cw * 0.12));
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas!.width = Math.round(cw * dpr);
      canvas!.height = Math.round(ch * dpr);
      canvas!.style.width = `${cw}px`;
      canvas!.style.height = `${ch}px`;

      ready = true;
      kick();
    }

    // Virtual pointer for the idle wave: a sine curve swept left to right
    function sweepTarget(now: number) {
      const period = SWEEP_MS + SWEEP_GAP_MS;
      const elapsed = now - sweepStart;
      const n = Math.floor(elapsed / period);
      const t = (elapsed % period) / SWEEP_MS;
      if (t > 1) return null; // resting between sweeps
      const pad = waveWidth() / 2;
      const x = -pad + t * (width + pad * 2);
      const mid = height * (n % 2 === 0 ? 0.45 : 0.55);
      const amp = height * 0.24;
      const y = mid + Math.sin(t * Math.PI * 2.4 + n * 1.7) * amp;
      return { x, y, first: t < 0.02 };
    }

    // The idle wave is a broad band, about half the hero tall
    function waveWidth() {
      return Math.max(brush * 2.5, Math.min(height * 0.55, width * 0.9));
    }

    function step(now: number, dt: number) {
      const idle = !reduced && now - lastMove > IDLE_MS;
      let tracking = hasTarget;
      let sweeping = false;

      if (idle) {
        if (sweepStart < 0) sweepStart = now;
        const s = sweepTarget(now);
        if (s) {
          if (s.first) {
            fx = s.x;
            fy = s.y;
            vx = vy = 0;
            jump = true;
          }
          targetX = s.x;
          targetY = s.y;
          tracking = true;
          sweeping = true;
          hasTarget = false;
        } else {
          tracking = false;
          jump = true;
        }
      } else {
        sweepStart = -1;
      }

      // Spring follower: turns jerky input into a smooth curve
      if (tracking) {
        if (reduced) {
          fx = targetX;
          fy = targetY;
        } else {
          const k = dt / 16.67;
          const stiffness = 0.085;
          const damping = Math.pow(0.74, k);
          vx = (vx + (targetX - fx) * stiffness * k) * damping;
          vy = (vy + (targetY - fy) * stiffness * k) * damping;
          fx += vx * k;
          fy += vy * k;
        }

        const lastPt = trail[trail.length - 1];
        if (jump || !lastPt || Math.hypot(fx - lastPt.x, fy - lastPt.y) > 2) {
          trail.push({
            x: fx,
            y: fy,
            t: now,
            brk: jump,
            w: sweeping ? waveWidth() : brush,
            life: sweeping ? WAVE_TRAIL_MS : TRAIL_MS,
          });
          jump = false;
        }
      }

      while (trail.length && now - trail[0].t > trail[0].life) trail.shift();
      if (trail.length) trail[0].brk = true;

      const moving = tracking && Math.hypot(vx, vy) > 0.05;
      return trail.length > 0 || moving || idle;
    }

    function buildMask(now: number) {
      const m = mctx!;
      m.setTransform(1, 0, 0, 1, 0, 0);
      m.globalCompositeOperation = "source-over";
      m.fillStyle = "#000";
      m.fillRect(0, 0, cols, rows);
      if (trail.length === 0) {
        mask.fill(0);
        return;
      }

      // Draw in hero coordinates, scaled down to one pixel per cell
      m.setTransform(1 / CELL_W, 0, 0, 1 / CELL_H, 0, 0);
      m.globalCompositeOperation = "lighten";
      m.lineCap = "round";
      m.lineJoin = "round";
      for (let i = 0; i < trail.length; i++) {
        const p = trail[i];
        const life = 1 - (now - p.t) / p.life;
        if (life <= 0) continue;
        const eased = life * life * (3 - 2 * life);
        const w = p.w * (0.35 + 0.65 * Math.sqrt(life));
        const g = Math.round(255 * eased);
        m.strokeStyle = m.fillStyle = `rgb(${g},${g},${g})`;
        if (p.brk || i === 0) {
          m.beginPath();
          m.arc(p.x, p.y, w / 2, 0, Math.PI * 2);
          m.fill();
        } else {
          const q = trail[i - 1];
          m.lineWidth = w;
          m.beginPath();
          m.moveTo(q.x, q.y);
          m.lineTo(p.x, p.y);
          m.stroke();
        }
      }

      const data = m.getImageData(0, 0, cols, rows).data;
      for (let i = 0; i < mask.length; i++) mask[i] = data[i * 4] / 255;

      // Two passes of a small separable blur for soft, even edges
      for (let pass = 0; pass < 2; pass++) {
        for (let r = 0; r < rows; r++) {
          const o = r * cols;
          for (let c = 0; c < cols; c++) {
            const a = mask[o + Math.max(0, c - 1)];
            const b = mask[o + c];
            const d = mask[o + Math.min(cols - 1, c + 1)];
            tmp[o + c] = (a + b * 2 + d) / 4;
          }
        }
        for (let r = 0; r < rows; r++) {
          const up = Math.max(0, r - 1) * cols;
          const o = r * cols;
          const dn = Math.min(rows - 1, r + 1) * cols;
          for (let c = 0; c < cols; c++) {
            mask[o + c] = (tmp[up + c] + tmp[o + c] * 2 + tmp[dn + c]) / 4;
          }
        }
      }
    }

    function draw() {
      const c = ctx!;
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.clearRect(0, 0, width, height);
      if (trail.length === 0) return;
      c.font = FONT;
      c.textAlign = "center";
      c.textBaseline = "middle";

      for (let row = 0; row < rows; row++) {
        const y0 = row * CELL_H;
        for (let col = 0; col < cols; col++) {
          const i = row * cols + col;
          const m = mask[i];
          if (m < MASK_MIN) continue;
          const a = Math.min(1, m * 1.25);
          const x0 = col * CELL_W;

          c.globalAlpha = a * 0.88;
          c.fillStyle = "rgb(4,7,12)";
          c.fillRect(x0, y0, CELL_W, CELL_H);

          // Glyphs thin out towards the soft edge of the ribbon
          const k = Math.round(chars[i] * Math.min(1, 0.25 + m));
          if (k === 0) continue;
          c.globalAlpha = Math.min(1, a * 1.1);
          c.fillStyle = colors[i];
          c.fillText(RAMP[k], x0 + CELL_W / 2, y0 + CELL_H / 2);
        }
      }
      c.globalAlpha = 1;
    }

    function frame(now: number) {
      raf = 0;
      if (disposed || !ready || !onScreen || document.hidden) {
        lastTime = 0;
        return;
      }
      const dt = lastTime ? Math.min(48, now - lastTime) : 16.67;
      lastTime = now;

      const active = step(now, dt);
      buildMask(now);
      draw();

      if (active) {
        raf = requestAnimationFrame(frame);
      } else {
        lastTime = 0;
        // Wake up again in time for the idle wave
        if (!reduced && !wakeTimer) {
          wakeTimer = window.setTimeout(() => {
            wakeTimer = 0;
            kick();
          }, Math.max(50, IDLE_MS - (now - lastMove) + 20));
        }
      }
    }

    function kick() {
      if (!raf && !disposed) raf = requestAnimationFrame(frame);
    }

    function onMove(e: PointerEvent) {
      if (!ready) return;
      const rect = host!.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      if (!hasTarget) {
        // Entering (or taking over from the wave): start a fresh ribbon here
        fx = x;
        fy = y;
        vx = vy = 0;
        jump = true;
      }
      targetX = x;
      targetY = y;
      hasTarget = true;
      lastMove = performance.now();
      kick();
    }

    function onLeave() {
      hasTarget = false;
      jump = true;
    }

    function onVisibility() {
      lastTime = 0;
      if (!document.hidden) kick();
    }

    function onReducedChange() {
      reduced = reducedQuery.matches;
      kick();
    }

    // Build off the critical path, once the photo itself has loaded
    function schedule() {
      if (buildTimer) return;
      buildTimer = window.setTimeout(() => {
        buildTimer = 0;
        if (!disposed) build();
      }, 120);
    }
    if (img.complete && img.naturalWidth) schedule();
    else img.addEventListener("load", schedule, { once: true });

    const resize = new ResizeObserver(() => {
      if (img.complete && img.naturalWidth) schedule();
    });
    resize.observe(host);

    const visible = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      lastTime = 0;
      if (onScreen) kick();
    });
    visible.observe(host);

    const passive = { passive: true } as const;
    section.addEventListener("pointermove", onMove, passive);
    section.addEventListener("pointerdown", onMove, passive);
    section.addEventListener("pointerup", onLeave, passive);
    section.addEventListener("pointercancel", onLeave, passive);
    section.addEventListener("pointerleave", onLeave, passive);
    document.addEventListener("visibilitychange", onVisibility);
    reducedQuery.addEventListener("change", onReducedChange);

    return () => {
      disposed = true;
      if (raf) cancelAnimationFrame(raf);
      if (buildTimer) window.clearTimeout(buildTimer);
      if (wakeTimer) window.clearTimeout(wakeTimer);
      resize.disconnect();
      visible.disconnect();
      img.removeEventListener("load", schedule);
      section.removeEventListener("pointermove", onMove);
      section.removeEventListener("pointerdown", onMove);
      section.removeEventListener("pointerup", onLeave);
      section.removeEventListener("pointercancel", onLeave);
      section.removeEventListener("pointerleave", onLeave);
      document.removeEventListener("visibilitychange", onVisibility);
      reducedQuery.removeEventListener("change", onReducedChange);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0"
    />
  );
}
