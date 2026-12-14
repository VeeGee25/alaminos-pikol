"use client";

import { useEffect, useRef } from "react";
import {
  CONTENT,
  DAMPING,
  DEPTH,
  END_GAP,
  LAYOUTS,
  REDUCED_MOTION_PROGRESS,
  SECTION_INSET,
} from "./config";
import { damp, pageProgress, pathAt, type Waypoint } from "./motion";
import type { PickleballScene } from "./scene";

/**
 * A 3D pickleball that flies down the whole of its parent as the page scrolls.
 * Place it first inside a positioned wrapper of <section>s; content raised with
 * z-[2] paints over it. Purely decorative.
 *
 * Three.js is downloaded after the page has mounted. The one animation frame
 * loop runs only while the ball still has somewhere to go.
 */
export function PickleballScroll() {
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    const page = root?.parentElement;
    if (!root || !page) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let scene: PickleballScene | null = null;
    let disposed = false;
    let current = 0;
    let target = 0;
    let rafId = 0;
    let lastFrame = 0;
    let waypoints: Waypoint[] = [];
    let startY = 0;
    let endY = 0;

    const readTarget = () => {
      if (reducedMotion.matches) return REDUCED_MOTION_PROGRESS;
      const bottom = page.getBoundingClientRect().bottom + window.scrollY;
      return pageProgress(window.scrollY, bottom - window.innerHeight);
    };

    // Height follows scroll evenly, so the ball stays on screen; x comes from the path.
    const draw = () => {
      const y = startY + (endY - startY) * current;
      const { x, z } = pathAt(waypoints, y);
      scene?.render(current, x, y, z);
    };

    const frame = (now: number) => {
      const dt = lastFrame ? Math.min(now - lastFrame, 100) : 1000 / 60;
      lastFrame = now;
      current = damp(current, target, DAMPING, dt);
      draw();
      // Settled: stop until the next scroll.
      rafId = current === target ? 0 : requestAnimationFrame(frame);
    };

    const onScroll = () => {
      if (!scene || reducedMotion.matches) return;
      target = readTarget();
      if (rafId) return;
      lastFrame = 0;
      rafId = requestAnimationFrame(frame);
    };

    /** Lay out the path from the sections' real positions and jump to the right place. */
    const snap = () => {
      if (!scene) return;
      const { clientWidth: width, clientHeight: height } = page;
      if (!width || !height) return;
      const { radius, startHeight } = LAYOUTS.find((l) => width >= l.minWidth) ?? LAYOUTS[LAYOUTS.length - 1];
      // Centre of the side margin, or hugging the edge when the margin is too narrow.
      const margin = Math.max(0, (width - CONTENT.maxWidth) / 2) + CONTENT.padding;
      const side = Math.max(radius + 6, margin / 2);
      waypoints = Array.from(page.querySelectorAll<HTMLElement>(":scope > section")).flatMap((section, i) => {
        const x = i % 2 === 0 ? width - side : side;
        const z = i % 2 === 0 ? DEPTH : -DEPTH;
        const inset = Math.min(SECTION_INSET, section.offsetHeight / 4);
        return [
          { y: section.offsetTop + inset, x, z },
          { y: section.offsetTop + section.offsetHeight - inset, x, z },
        ];
      });
      if (!waypoints.length) return;
      startY = window.innerHeight * startHeight;
      endY = height - Math.max(END_GAP, radius * 2);
      scene.resize(radius);
      current = target = readTarget();
      draw();
    };

    // Also runs when late content (courts, sessions) changes the page height.
    const resizeObserver = new ResizeObserver(snap);

    const load = async () => {
      try {
        const { createPickleballScene } = await import("./scene");
        if (disposed) return;
        scene = createPickleballScene();
        root.appendChild(scene.canvas);
        snap();
        resizeObserver.observe(page);
      } catch (error) {
        // No WebGL (or the chunk failed to load): the page works without the ball.
        console.warn("Pickleball effect unavailable", error);
      }
    };
    void load();

    window.addEventListener("scroll", onScroll, { passive: true });
    reducedMotion.addEventListener("change", snap);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      window.removeEventListener("scroll", onScroll);
      reducedMotion.removeEventListener("change", snap);
      scene?.dispose();
      scene = null;
    };
  }, []);

  return <div ref={rootRef} aria-hidden="true" className="pointer-events-none absolute inset-0 z-[1] overflow-hidden" />;
}
