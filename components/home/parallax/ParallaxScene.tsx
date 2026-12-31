"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import { cn } from "@/lib/cn";
import { SCENE_HEIGHT, SCENE_LAYERS, SCENE_WIDTH } from "./layers";

const RATIO = SCENE_WIDTH / SCENE_HEIGHT;
/** Extra scene kept past each edge so moving layers never reveal an edge. */
const BLEED = "1.25rem";

/*
 * The stage is the shared 1536×1024 canvas, scaled like `object-fit: cover`
 * (plus BLEED on every side) inside the scene box. `--scene-fx`/`--scene-fy`
 * (0–1, set by the parent) pick which point of the photo stays centred; the
 * clamp() keeps the stage covering the box whatever the focus.
 */
const stageStyle = {
  "--scene-w": `max(calc(100cqw + 2 * ${BLEED}), calc((100cqh + 2 * ${BLEED}) * ${RATIO}))`,
  width: "var(--scene-w)",
  height: `calc(var(--scene-w) / ${RATIO})`,
  left: `clamp(calc(100cqw - var(--scene-w) + ${BLEED}), calc(50cqw - var(--scene-fx, 0.5) * var(--scene-w)), -${BLEED})`,
  top: `clamp(calc(100cqh - var(--scene-w) / ${RATIO} + ${BLEED}), calc(50cqh - var(--scene-fy, 0.5) * var(--scene-w) / ${RATIO}), -${BLEED})`,
} as CSSProperties;

/**
 * Touch devices (no pointer to follow): the scene glides on its own between
 * two points, pausing briefly at each, then back. Points are in the same
 * -1..1 space as the pointer; one full A→B→A loop takes AUTO_PERIOD_MS.
 */
const AUTO_FROM = { x: -0.85, y: -0.35 };
const AUTO_TO = { x: 0.85, y: 0.35 };
const AUTO_PERIOD_MS = 12000;
/** Share of each half-loop spent travelling (the rest is the pause). */
const AUTO_TRAVEL = 0.8;
/** Movement scale on touch devices (1 = the full desktop depths). */
const AUTO_INTENSITY = 0.75;

/** Position along the A→B→A loop at time `ms`; starts mid-way so it begins at rest (0,0). */
function autoPoint(ms: number) {
  const u = (ms / AUTO_PERIOD_MS + AUTO_TRAVEL / 4) % 1;
  const half = u < 0.5 ? u * 2 : (u - 0.5) * 2; // 0..1 within this half-loop
  const p = Math.min(half / AUTO_TRAVEL, 1); // 0..1 travel, then hold at 1
  const eased = (1 - Math.cos(Math.PI * p)) / 2; // ease-in-out
  const t = u < 0.5 ? eased : 1 - eased; // going A→B, then B→A
  return {
    x: AUTO_FROM.x + (AUTO_TO.x - AUTO_FROM.x) * t,
    y: AUTO_FROM.y + (AUTO_TO.y - AUTO_FROM.y) * t,
  };
}

/** The scene moves by itself this long, then comes to rest (WCAG 2.2.2). */
const SETTLE_MS = 5000;

/** Fallback: show the scene even if an image never finishes decoding. */
const REVEAL_TIMEOUT_MS = 4000;

const clamp = (v: number) => Math.max(-1, Math.min(1, v));

/**
 * Layered photo scene with pointer parallax (desktop), a slow point-to-point
 * glide on touch devices, and a faint idle sway.
 * Fills its (positioned) parent; purely decorative.
 *
 * At rest every layer sits at its original place in the source photo; motion
 * is only ever a translate offset on top of that. Transforms are written
 * straight to the DOM from one requestAnimationFrame loop (no React state per
 * frame), and the loop only runs while the scene is on screen.
 */
export function ParallaxScene({ className }: { className?: string }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const layerRefs = useRef<Array<HTMLImageElement | null>>([]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const layers = SCENE_LAYERS.map((layer, i) => ({
      layer,
      el: layerRefs.current[i],
    })).filter((l): l is { layer: (typeof SCENE_LAYERS)[number]; el: HTMLImageElement } => l.el !== null);

    // --- Loading: reveal the whole scene at once, never half-built. ---
    let revealed = false;
    const reveal = () => {
      if (revealed) return;
      revealed = true;
      root.dataset.ready = "true";
    };
    const revealTimer = window.setTimeout(reveal, REVEAL_TIMEOUT_MS);
    Promise.all(layers.map(({ el }) => el.decode().catch(() => undefined))).then(reveal);

    // --- Motion ---
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
    const desktop = window.matchMedia("(min-width: 1024px)");
    const tablet = window.matchMedia("(min-width: 768px)");

    const target = { x: 0, y: 0 };
    // Each layer eases toward the camera target at its own speed.
    const lagged = layers.map(() => ({ x: 0, y: 0 }));
    let pointerInside = false;
    let idleWeight = 1;
    let onScreen = true;
    let rafId = 0;
    let lastFrame = 0;
    let autoStart = -1;
    let firstFrame = -1;

    const intensity = () => (desktop.matches ? 1 : tablet.matches ? 0.6 : 0.4);

    const frame = (now: number) => {
      rafId = requestAnimationFrame(frame);
      const touchOnly = !finePointer.matches;
      if (firstFrame < 0) firstFrame = now;
      // 1 while the scene glides on its own, easing to 0 over the last two seconds.
      const settle = Math.max(0, Math.min(1, (SETTLE_MS - (now - firstFrame)) / 2000));
      if (touchOnly) {
        // No pointer to follow: drive the target along the auto path instead.
        if (autoStart < 0) autoStart = now;
        const a = autoPoint(now - autoStart);
        target.x = a.x * settle;
        target.y = a.y * settle;
      }

      // Frame-rate independent easing: `ease(speed)` is the per-frame factor at this dt.
      const dt = lastFrame ? Math.min(now - lastFrame, 100) : 16.67;
      lastFrame = now;
      const ease = (speed: number) => 1 - Math.pow(1 - speed, dt / 16.67);

      // Idle sway of the whole camera: slow, incommensurate sines so it never
      // visibly loops. It fades back while the pointer is driving the scene.
      idleWeight += ((pointerInside ? 0.25 : 1) - idleWeight) * ease(0.04);
      const idleAmp = 0.12 * idleWeight * settle;
      const t = now / 1000;
      const camX =
        target.x + (Math.sin((t * 2 * Math.PI) / 17) * 0.8 + Math.sin((t * 2 * Math.PI) / 7.3) * 0.2) * idleAmp;
      const camY = target.y + Math.sin((t * 2 * Math.PI) / 13) * idleAmp;

      const s = touchOnly ? AUTO_INTENSITY : intensity();
      layers.forEach(({ layer, el }, i) => {
        const p = lagged[i];
        const k = ease(layer.speed);
        p.x += (camX - p.x) * k;
        p.y += (camY - p.y) * k;
        let x = p.x * layer.depthX;
        let y = p.y * layer.depthY;
        if (layer.drift) {
          const phase = (t * 2 * Math.PI) / layer.drift.period;
          x += Math.sin(phase) * layer.drift.x * idleWeight * settle;
          y += Math.sin(phase * 0.7 + 1) * layer.drift.y * idleWeight * settle;
        }
        el.style.transform = `translate3d(${(x * s).toFixed(2)}px, ${(y * s).toFixed(2)}px, 0)`;
      });
    };

    const start = () => {
      if (rafId || reducedMotion.matches || !onScreen || document.hidden) return;
      root.dataset.animating = "true";
      lastFrame = 0;
      rafId = requestAnimationFrame(frame);
    };
    const stop = () => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = 0;
      delete root.dataset.animating;
    };
    const resetToRest = () => {
      target.x = target.y = 0;
      for (const p of lagged) p.x = p.y = 0;
      autoStart = -1;
      for (const { el } of layers) el.style.transform = "";
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === "touch" || !finePointer.matches || reducedMotion.matches) return;
      const rect = root.getBoundingClientRect();
      pointerInside =
        e.clientX >= rect.left && e.clientX <= rect.right && e.clientY >= rect.top && e.clientY <= rect.bottom;
      if (pointerInside) {
        target.x = clamp(((e.clientX - rect.left) / rect.width - 0.5) * 2);
        target.y = clamp(((e.clientY - rect.top) / rect.height - 0.5) * 2);
      } else {
        target.x = target.y = 0;
      }
    };
    const onPointerExit = () => {
      pointerInside = false;
      target.x = target.y = 0;
    };
    const onVisibility = () => (document.hidden ? stop() : start());
    const onReducedMotion = () => {
      if (reducedMotion.matches) {
        stop();
        resetToRest();
      } else {
        start();
      }
    };

    const observer = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      if (onScreen) start();
      else stop();
    });
    observer.observe(root);

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", onPointerExit);
    window.addEventListener("blur", onPointerExit);
    document.addEventListener("visibilitychange", onVisibility);
    reducedMotion.addEventListener("change", onReducedMotion);
    start();

    return () => {
      stop();
      window.clearTimeout(revealTimer);
      observer.disconnect();
      window.removeEventListener("pointermove", onPointerMove);
      document.documentElement.removeEventListener("pointerleave", onPointerExit);
      window.removeEventListener("blur", onPointerExit);
      document.removeEventListener("visibilitychange", onVisibility);
      reducedMotion.removeEventListener("change", onReducedMotion);
    };
  }, []);

  return (
    <div
      ref={rootRef}
      aria-hidden="true"
      style={{ containerType: "size" }}
      className={cn("parallax-scene group pointer-events-none absolute inset-0 select-none overflow-hidden", className)}
    >
      <div className="absolute" style={stageStyle}>
        {SCENE_LAYERS.map((layer, i) => (
          <picture key={layer.id} style={{ display: "contents" }}>
            {/* Phones render the stage ~1100px wide: a smaller file is plenty and loads much faster. */}
            <source media="(max-width: 767px)" srcSet={layer.src.replace(".webp", "-sm.webp")} type="image/webp" />
            <img
            ref={(el) => {
              layerRefs.current[i] = el;
            }}
            src={layer.src}
            alt=""
            width={SCENE_WIDTH}
            height={SCENE_HEIGHT}
            draggable={false}
            loading="eager"
            fetchPriority={i < 4 ? "high" : "auto"}
            decoding="async"
            className="absolute max-w-none group-data-[animating=true]:will-change-transform"
            style={
              layer.box
                ? {
                    left: `${layer.box.left}%`,
                    top: `${layer.box.top}%`,
                    width: `${layer.box.width}%`,
                    height: `${layer.box.height}%`,
                    translate: layer.restOffset,
                  }
                : {
                    inset: 0,
                    width: "100%",
                    height: "100%",
                    translate: layer.restOffset,
                  }
            }
          />
          </picture>
        ))}
      </div>
    </div>
  );
}
