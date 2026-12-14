"use client";

import { useEffect, useRef } from "react";
import { DAMPING, LAYOUTS, REDUCED_MOTION_PROGRESS, SCROLL_END, SCROLL_START } from "./config";
import { damp, scrollProgress } from "./motion";
import type { PickleballScene } from "./scene";

/**
 * A 3D pickleball that flies down its parent section as the page scrolls.
 * Place it inside a positioned section, before the content, so the content
 * paints on top. Purely decorative.
 *
 * Three.js is downloaded only when the section gets close to the screen. The
 * one animation frame loop runs only while the ball still has somewhere to go.
 */
export function PickleballScroll() {
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    const section = root?.parentElement;
    if (!root || !section) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let scene: PickleballScene | null = null;
    let disposed = false;
    let loading = false;
    let near = false;
    let current = 0;
    let target = 0;
    let rafId = 0;
    let lastFrame = 0;

    const readTarget = () => {
      if (reducedMotion.matches) return REDUCED_MOTION_PROGRESS;
      const rect = section.getBoundingClientRect();
      return scrollProgress(rect.top, rect.height, window.innerHeight, SCROLL_START, SCROLL_END);
    };

    const frame = (now: number) => {
      const dt = lastFrame ? Math.min(now - lastFrame, 100) : 1000 / 60;
      lastFrame = now;
      current = damp(current, target, DAMPING, dt);
      scene?.render(current);
      // Settled: stop until the next scroll.
      rafId = current === target ? 0 : requestAnimationFrame(frame);
    };
    const schedule = () => {
      if (rafId || !scene || !near) return;
      lastFrame = 0;
      rafId = requestAnimationFrame(frame);
    };

    const onScroll = () => {
      if (!near || reducedMotion.matches) return;
      target = readTarget();
      schedule();
    };
    /** Jump straight to the right place (first paint, resize, motion preference). */
    const snap = () => {
      if (!scene) return;
      const { clientWidth: width, clientHeight: height } = section;
      const layout = LAYOUTS.find((l) => width >= l.minWidth) ?? LAYOUTS[LAYOUTS.length - 1];
      scene.resize(width, height, layout);
      current = target = readTarget();
      scene.render(current);
    };

    const load = async () => {
      if (loading) return;
      loading = true;
      try {
        const { createPickleballScene } = await import("./scene");
        if (disposed) return;
        scene = createPickleballScene();
        root.appendChild(scene.canvas);
        snap();
      } catch (error) {
        // No WebGL (or the chunk failed to load): the section works without the ball.
        console.warn("Pickleball effect unavailable", error);
      }
    };

    const observer = new IntersectionObserver(
      ([entry]) => {
        near = entry.isIntersecting;
        if (!near) return;
        if (scene) {
          target = readTarget();
          schedule();
        } else {
          void load();
        }
      },
      { rootMargin: "50% 0px" },
    );
    observer.observe(section);

    // Also covers fonts and late content changing the section's height.
    const resizeObserver = new ResizeObserver(snap);
    resizeObserver.observe(section);
    window.addEventListener("scroll", onScroll, { passive: true });
    reducedMotion.addEventListener("change", snap);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      observer.disconnect();
      resizeObserver.disconnect();
      window.removeEventListener("scroll", onScroll);
      reducedMotion.removeEventListener("change", snap);
      scene?.dispose();
      scene = null;
    };
  }, []);

  return <div ref={rootRef} aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden" />;
}
