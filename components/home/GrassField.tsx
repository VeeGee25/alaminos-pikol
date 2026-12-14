"use client";

import { useEffect, useRef } from "react";
import type { GrassScene } from "./grass/scene";
import { BALL_MOVE_EVENT, type BallPosition } from "./pickleball/config";

/** Radius the mouse pointer brushes (px). */
const POINTER_RADIUS = 28;

/**
 * Short grass filling its positioned parent. It sways in the wind, and the ball
 * (and the mouse) push it over, leaving a path that springs back. Purely
 * decorative: without WebGL the parent's own background shows.
 */
export function GrassField() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = ref.current;
    const host = root?.parentElement;
    if (!root || !host) return;

    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    let scene: GrassScene | null = null;
    let disposed = false;
    let visible = false;
    let rafId = 0;
    const started = performance.now();
    const seconds = () => (performance.now() - started) / 1000;
    const last: Record<string, { x: number; y: number } | undefined> = {};

    const frame = () => {
      scene?.render(seconds());
      rafId = requestAnimationFrame(frame);
    };
    // Animate only while on screen; a single frame for reduced motion.
    const sync = () => {
      cancelAnimationFrame(rafId);
      rafId = 0;
      if (!scene || !visible) return;
      if (still.matches) scene.render(0);
      else frame();
    };

    const press = (source: string, clientX: number, clientY: number, radius: number) => {
      if (!scene || !visible || still.matches) return;
      const box = root.getBoundingClientRect();
      const to = { x: clientX - box.left, y: clientY - box.top };
      let from = last[source] ?? to;
      last[source] = to;
      if (Math.hypot(to.x - from.x, to.y - from.y) > 300) from = to; // a jump, not a roll
      scene.press(from, to, radius, seconds());
    };

    const onBall = (e: Event) => {
      const { x, y, radius } = (e as CustomEvent<BallPosition>).detail;
      press("ball", x, y, radius * 1.05);
    };
    const onPointer = (e: PointerEvent) => press("pointer", e.clientX, e.clientY, POINTER_RADIUS);
    const onLeave = () => delete last.pointer;

    const resizeObserver = new ResizeObserver(() => {
      if (!scene || !root.clientWidth || !root.clientHeight) return;
      scene.resize(root.clientWidth, root.clientHeight);
      sync();
    });
    const viewObserver = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });

    const load = async () => {
      try {
        const { createGrassScene } = await import("./grass/scene");
        if (disposed) return;
        scene = createGrassScene();
        root.appendChild(scene.canvas);
        resizeObserver.observe(root);
        viewObserver.observe(root);
      } catch (error) {
        console.warn("Grass effect unavailable", error);
      }
    };
    void load();

    window.addEventListener(BALL_MOVE_EVENT, onBall);
    host.addEventListener("pointermove", onPointer);
    host.addEventListener("pointerleave", onLeave);
    still.addEventListener("change", sync);
    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      viewObserver.disconnect();
      window.removeEventListener(BALL_MOVE_EVENT, onBall);
      host.removeEventListener("pointermove", onPointer);
      host.removeEventListener("pointerleave", onLeave);
      still.removeEventListener("change", sync);
      scene?.dispose();
      scene = null;
    };
  }, []);

  return <div ref={ref} aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden" />;
}
