"use client";

import { useEffect, useRef } from "react";

/*
 * Decorative "backend" layer for the hero.
 *
 * The photo is the outcome. Where the pointer moves, the same photo shows
 * through as ASCII, sampled from the hero <img> with the same object-cover crop
 * so the characters line up with the picture underneath.
 *
 * Every grid cell has a "heat" value. The pointer paints heat along its path
 * and the heat cools down over time, so the ASCII follows the pointer as a
 * fading motion trail. When nobody has moved the pointer for a while, a soft
 * wave sweeps across the photo instead.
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
const FLICKER_COLOR = "rgb(170,205,255)";

const COOL_MS = 650; // how fast the trail fades (time constant)
const IDLE_MS = 2200; // no pointer movement for this long starts the wave
const WAVE_MS = 4200; // one sweep across the hero
const WAVE_GAP_MS = 1400; // pause between sweeps
const HEAT_MIN = 0.03;

function hash(a: number, b: number, c: number) {
  let x = Math.imul(a, 73856093) ^ Math.imul(b, 19349663) ^ Math.imul(c, 83492791);
  x = Math.imul(x ^ (x >>> 13), 1274126177);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967295;
}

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
    if (!sctx) return;

    const reducedQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reduced = reducedQuery.matches;

    // ASCII grid, rebuilt on resize
    let cols = 0;
    let rows = 0;
    let chars = new Uint8Array(0);
    let colors: string[] = [];
    let heat = new Float32Array(0);
    let ready = false;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let brush = 70;

    // Pointer state
    let lastX = -1;
    let lastY = -1;
    let lastMove = performance.now();
    let waveAmp = 0;
    let waveStart = 0;

    let onScreen = true;
    let raf = 0;
    let buildTimer = 0;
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
        chars[i] = v < 0.07 ? 0 : Math.max(1, Math.round(v * last));
        // Keep the photo's hue, lift it so the glyphs read on the dark cells
        const peak = Math.max(data[o], data[o + 1], data[o + 2], 1);
        const gain = (110 + 145 * v) / peak;
        const r = Math.min(255, Math.round(data[o] * gain));
        const g = Math.min(255, Math.round(data[o + 1] * gain));
        const b = Math.min(255, Math.round(data[o + 2] * gain));
        colors[i] = `rgb(${r},${g},${b})`;
      }
      heat = new Float32Array(count);

      brush = Math.min(95, Math.max(55, cw * 0.055));
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas!.width = Math.round(cw * dpr);
      canvas!.height = Math.round(ch * dpr);
      canvas!.style.width = `${cw}px`;
      canvas!.style.height = `${ch}px`;

      ready = true;
      kick();
    }

    // Add heat in a soft circle around (px, py)
    function stamp(px: number, py: number, strength: number) {
      const c0 = Math.max(0, Math.floor((px - brush) / CELL_W));
      const c1 = Math.min(cols - 1, Math.floor((px + brush) / CELL_W));
      const r0 = Math.max(0, Math.floor((py - brush) / CELL_H));
      const r1 = Math.min(rows - 1, Math.floor((py + brush) / CELL_H));
      for (let row = r0; row <= r1; row++) {
        const cy = row * CELL_H + CELL_H / 2;
        for (let col = c0; col <= c1; col++) {
          const cx = col * CELL_W + CELL_W / 2;
          const d = Math.hypot(cx - px, cy - py) / brush;
          if (d >= 1) continue;
          const add = strength * (1 - d * d);
          const i = row * cols + col;
          heat[i] = Math.min(1, heat[i] + add);
        }
      }
    }

    // Paint along the segment so fast moves leave a continuous trail
    function paint(x: number, y: number) {
      if (lastX < 0) {
        stamp(x, y, 0.6);
      } else {
        const dist = Math.hypot(x - lastX, y - lastY);
        const steps = Math.max(1, Math.ceil(dist / (brush * 0.35)));
        for (let s = 1; s <= steps; s++) {
          const t = s / steps;
          stamp(lastX + (x - lastX) * t, lastY + (y - lastY) * t, 0.45);
        }
      }
      lastX = x;
      lastY = y;
    }

    // Idle wave: a soft diagonal band with a wobbly front, sweeping left to right
    function waveAt(cx: number, cy: number, front: number) {
      const along = cx * 0.86 + cy * 0.5;
      const wobble = Math.sin(cy / 55 + front / 140) * 38 + Math.sin(cx / 90) * 18;
      const d = (along + wobble - front) / 90;
      return Math.exp(-d * d);
    }

    function frame(now: number) {
      raf = 0;
      if (disposed || !ready || !onScreen || document.hidden) {
        lastTime = 0;
        return;
      }
      const dt = lastTime ? Math.min(64, now - lastTime) : 16;
      lastTime = now;

      // Cool the trail
      const cool = Math.exp(-dt / COOL_MS);
      let hot = false;
      for (let i = 0; i < heat.length; i++) {
        if (heat[i] > 0) {
          const h = heat[i] * cool;
          heat[i] = h < HEAT_MIN ? 0 : h;
          if (h >= HEAT_MIN) hot = true;
        }
      }

      // Fade the idle wave in and out
      const idle = !reduced && now - lastMove > IDLE_MS;
      if (idle && waveAmp === 0) waveStart = now;
      waveAmp += ((idle ? 1 : 0) - waveAmp) * (1 - Math.exp(-dt / 400));
      if (!idle && waveAmp < 0.01) waveAmp = 0;

      let front = -1e9;
      if (waveAmp > 0) {
        const span = width * 0.86 + height * 0.5;
        const period = WAVE_MS + WAVE_GAP_MS;
        const t = ((now - waveStart) % period) / WAVE_MS;
        front = -200 + t * (span + 400);
      }

      draw(now, front);

      if (hot || waveAmp > 0) {
        raf = requestAnimationFrame(frame);
      } else {
        lastTime = 0;
        // Wake up again in time for the idle wave
        if (!reduced) window.setTimeout(kick, Math.max(50, IDLE_MS - (now - lastMove) + 20));
      }
    }

    function draw(now: number, front: number) {
      const c = ctx!;
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.clearRect(0, 0, width, height);
      c.font = FONT;
      c.textAlign = "center";
      c.textBaseline = "middle";

      const bucket = reduced ? 0 : 1 + Math.floor(now / 110);
      const waveOn = waveAmp > 0;

      for (let row = 0; row < rows; row++) {
        const cy = row * CELL_H + CELL_H / 2;
        for (let col = 0; col < cols; col++) {
          const i = row * cols + col;
          let h = heat[i];
          if (waveOn) {
            const cx = col * CELL_W + CELL_W / 2;
            const w = waveAt(cx, cy, front) * waveAmp * 0.85;
            if (w > h) h = w;
          }
          if (h < HEAT_MIN) continue;

          // Ease so the trail has a solid core and a soft tail
          const a = h * h * (3 - 2 * h);
          const x0 = col * CELL_W;
          const y0 = row * CELL_H;

          c.globalAlpha = a * 0.92;
          c.fillStyle = "rgb(4,7,12)";
          c.fillRect(x0, y0, CELL_W, CELL_H);

          let k = chars[i];
          let color = colors[i];
          // At the edge of the trail the "data" is still resolving: glyphs flicker
          if (bucket && h < 0.55 && hash(col, row, bucket) < (0.55 - h) * 0.6) {
            k = 1 + Math.floor(hash(col, row, bucket + 7) * (RAMP.length - 1));
            color = FLICKER_COLOR;
          }
          if (k === 0) continue;
          c.globalAlpha = Math.min(1, a * 1.15);
          c.fillStyle = color;
          c.fillText(RAMP[k], x0 + CELL_W / 2, y0 + CELL_H / 2);
        }
      }
      c.globalAlpha = 1;
    }

    function kick() {
      if (!raf && !disposed) raf = requestAnimationFrame(frame);
    }

    function onMove(e: PointerEvent) {
      if (!ready) return;
      const rect = host!.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      lastMove = performance.now();
      paint(x, y);
      kick();
    }

    function onLeave() {
      lastX = -1;
      lastY = -1;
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
