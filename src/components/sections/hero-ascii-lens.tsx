"use client";

import { useEffect, useRef } from "react";

/*
 * Decorative "backend" lens for the hero.
 *
 * The photo is the outcome; around the pointer a soft-edged lens shows the same
 * photo as ASCII, sampled from the hero <img> with the same object-cover crop so
 * the characters register with the picture underneath.
 *
 * The canvas is only as big as the lens and is moved with a transform; only the
 * few hundred glyphs inside it are redrawn per frame. It must be rendered inside
 * the element that holds the hero <img> (it reads the image and size from there)
 * and listens for pointer events on the closest <section>.
 */

const RAMP = " .:-=+</>*{}#%@";
const CELL_W = 8;
const CELL_H = 14;
const FONT =
  '600 12px ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace';
const FLICKER_COLOR = "rgba(170,205,255,0.85)";
const TOUCH_LINGER_MS = 1600;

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
    const noHover = window.matchMedia("(hover: none)").matches;
    let reduced = reducedQuery.matches;

    // ASCII grid (one cell per character), rebuilt on resize
    let cols = 0;
    let rows = 0;
    let chars = new Uint8Array(0);
    let colors: string[] = [];
    let ready = false;

    // Lens geometry
    let width = 0;
    let height = 0;
    let radius = 110;
    let size = 220;
    let dpr = 1;

    // Lens state
    let x = 0;
    let y = 0;
    let targetX = 0;
    let targetY = 0;
    let alpha = 0;
    let hovering = false;
    let interacted = false;
    let touchUntil = 0;
    let onScreen = true;
    let raf = 0;
    let idle = 0;
    let lastTime = 0;
    let lastKey = "";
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
        return; // tainted canvas: leave the lens off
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
        // Keep the photo's hue, lift it so the glyphs read on the dark lens
        const peak = Math.max(data[o], data[o + 1], data[o + 2], 1);
        const gain = (110 + 145 * v) / peak;
        const r = Math.min(255, Math.round(data[o] * gain));
        const g = Math.min(255, Math.round(data[o + 1] * gain));
        const b = Math.min(255, Math.round(data[o + 2] * gain));
        colors[i] = `rgb(${r},${g},${b})`;
      }

      radius = Math.min(150, Math.max(100, cw * 0.095));
      size = Math.ceil(radius * 2);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas!.width = Math.round(size * dpr);
      canvas!.height = Math.round(size * dpr);
      canvas!.style.width = `${size}px`;
      canvas!.style.height = `${size}px`;

      ready = true;
      lastKey = "";
      kick();
    }

    function draw(bucket: number) {
      // Snap the canvas to device pixels so glyphs stay crisp while it moves
      const ox = Math.round((x - radius) * dpr) / dpr;
      const oy = Math.round((y - radius) * dpr) / dpr;
      const key = `${ox}|${oy}|${bucket}`;
      if (key === lastKey) return;
      lastKey = key;

      const c = ctx!;
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.globalCompositeOperation = "source-over";
      c.clearRect(0, 0, size, size);
      c.fillStyle = "rgba(4,7,12,0.94)";
      c.fillRect(0, 0, size, size);

      c.font = FONT;
      c.textAlign = "center";
      c.textBaseline = "middle";
      const c0 = Math.max(0, Math.floor(ox / CELL_W));
      const c1 = Math.min(cols - 1, Math.floor((ox + size) / CELL_W));
      const r0 = Math.max(0, Math.floor(oy / CELL_H));
      const r1 = Math.min(rows - 1, Math.floor((oy + size) / CELL_H));
      for (let row = r0; row <= r1; row++) {
        const cy = row * CELL_H + CELL_H / 2 - oy;
        for (let col = c0; col <= c1; col++) {
          const cx = col * CELL_W + CELL_W / 2 - ox;
          const d = Math.hypot(cx - radius, cy - radius) / radius;
          if (d > 1) continue;
          const i = row * cols + col;
          let k = chars[i];
          let color = colors[i];
          // Towards the rim the "data" is still resolving: a few glyphs flicker
          if (bucket && d > 0.55 && hash(col, row, bucket) < (d - 0.55) * 0.45) {
            k = 1 + Math.floor(hash(col, row, bucket + 7) * (RAMP.length - 1));
            color = FLICKER_COLOR;
          }
          if (k === 0) continue;
          c.fillStyle = color;
          c.fillText(RAMP[k], cx, cy);
        }
      }

      // Faint scanlines, locked to the page rather than to the lens
      c.fillStyle = "rgba(255,255,255,0.035)";
      for (let ly = -(((oy % 4) + 4) % 4); ly < size; ly += 4) {
        c.fillRect(0, ly, size, 1);
      }

      // Soft edge
      c.globalCompositeOperation = "destination-in";
      const mask = c.createRadialGradient(radius, radius, 0, radius, radius, radius);
      mask.addColorStop(0, "rgba(0,0,0,1)");
      mask.addColorStop(0.66, "rgba(0,0,0,1)");
      mask.addColorStop(1, "rgba(0,0,0,0)");
      c.fillStyle = mask;
      c.fillRect(0, 0, size, size);

      // Hairline ring
      c.globalCompositeOperation = "source-over";
      c.strokeStyle = "rgba(170,205,255,0.2)";
      c.lineWidth = 1;
      c.beginPath();
      c.arc(radius, radius, radius * 0.78, 0, Math.PI * 2);
      c.stroke();

      canvas!.style.transform = `translate3d(${ox}px,${oy}px,0)`;
    }

    function frame(now: number) {
      raf = 0;
      if (disposed || !ready || !onScreen || document.hidden) return;
      const dt = lastTime ? Math.min(64, now - lastTime) : 16;
      lastTime = now;

      // Slow self-moving lens: always on touch screens, and on desktop only as an
      // intro until the pointer first enters the hero. Never with reduced motion.
      const auto = !reduced && (noHover || !interacted);
      const following = hovering || now < touchUntil;
      const show = following || auto;

      if (!following && auto) {
        if (width < 768) {
          targetX = width * (0.5 + 0.3 * Math.sin(now / 4300));
          targetY = height * (0.3 + 0.13 * Math.sin(now / 3100 + 1.3));
        } else {
          targetX = width * (0.66 + 0.2 * Math.sin(now / 5200));
          targetY = height * (0.42 + 0.2 * Math.sin(now / 3700 + 1.3));
        }
      }

      if (reduced || alpha < 0.01) {
        x = targetX;
        y = targetY;
      } else {
        const ease = 1 - Math.exp(-dt / 90);
        x += (targetX - x) * ease;
        y += (targetY - y) * ease;
      }
      alpha += ((show ? 1 : 0) - alpha) * (1 - Math.exp(-dt / 140));

      if (!show && alpha < 0.01) {
        alpha = 0;
        lastTime = 0;
        canvas!.style.opacity = "0";
        return;
      }

      draw(reduced ? 0 : 1 + Math.floor(now / 110));
      canvas!.style.opacity = alpha.toFixed(3);
      raf = requestAnimationFrame(frame);
    }

    function kick() {
      if (!raf && !disposed) raf = requestAnimationFrame(frame);
    }

    function setTarget(e: PointerEvent) {
      const rect = host!.getBoundingClientRect();
      targetX = e.clientX - rect.left;
      targetY = e.clientY - rect.top;
    }

    function onPointer(e: PointerEvent) {
      setTarget(e);
      if (e.pointerType === "touch") {
        touchUntil = Infinity;
      } else {
        hovering = true;
        interacted = true;
      }
      kick();
    }

    function onRelease(e: PointerEvent) {
      if (e.pointerType === "touch") {
        touchUntil = performance.now() + TOUCH_LINGER_MS;
      } else if (e.type === "pointerleave") {
        hovering = false;
      }
      kick();
    }

    function onVisibility() {
      lastTime = 0;
      if (!document.hidden) kick();
    }

    function onReducedChange() {
      reduced = reducedQuery.matches;
      lastKey = "";
      kick();
    }

    // Build off the critical path, once the photo itself has loaded
    function schedule() {
      if (idle) return;
      idle = window.setTimeout(() => {
        idle = 0;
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
    section.addEventListener("pointermove", onPointer, passive);
    section.addEventListener("pointerdown", onPointer, passive);
    section.addEventListener("pointerup", onRelease, passive);
    section.addEventListener("pointercancel", onRelease, passive);
    section.addEventListener("pointerleave", onRelease, passive);
    document.addEventListener("visibilitychange", onVisibility);
    reducedQuery.addEventListener("change", onReducedChange);

    return () => {
      disposed = true;
      if (raf) cancelAnimationFrame(raf);
      if (idle) window.clearTimeout(idle);
      resize.disconnect();
      visible.disconnect();
      img.removeEventListener("load", schedule);
      section.removeEventListener("pointermove", onPointer);
      section.removeEventListener("pointerdown", onPointer);
      section.removeEventListener("pointerup", onRelease);
      section.removeEventListener("pointercancel", onRelease);
      section.removeEventListener("pointerleave", onRelease);
      document.removeEventListener("visibilitychange", onVisibility);
      reducedQuery.removeEventListener("change", onReducedChange);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute left-0 top-0 opacity-0 will-change-transform"
    />
  );
}
