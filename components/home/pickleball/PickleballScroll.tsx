"use client";

import { useEffect, useRef } from "react";
import { BALL_MOVE_EVENT, DAMPING, DEPTH, EDGE_CHANCE, END_GAP, LAYOUTS, MIN_SWING, REDUCED_MOTION_PROGRESS, TURN_GAP, TURN_SLACK, type BallPosition } from "./config";
import { damp, followScroll, pageProgress, pathAt, randomRoute, routeThrough, seededRandom, type ScrollTurn, type Waypoint } from "./motion";
import type { PickleballScene } from "./scene";

/**
 * A 3D pickleball that flies down its parent as the page scrolls, starting in
 * the second section (below the hero).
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
    let startScroll = 0; // scroll position where the flight begins
    let ballRadius = 0;
    const newSeed = () => Math.floor(Math.random() * 2 ** 32);
    let seed = newSeed(); // a new route each visit, and each time the scroll turns round
    let turn: ScrollTurn = { direction: 1, extreme: window.scrollY };
    // Where the ball was when the route last changed; widths are shares so it survives a resize.
    let pin: { progress: number; across: number; z: number } | null = null;
    let minX = 0;
    let maxX = 0;

    const layRoute = () => {
      const route = randomRoute(seededRandom(seed), {
        startY,
        endY,
        minX,
        maxX,
        gap: TURN_GAP,
        minSwing: MIN_SWING,
        edgeChance: EDGE_CHANCE,
        depth: DEPTH,
      });
      if (!pin) return route;
      const through = { y: startY + (endY - startY) * pin.progress, x: minX + pin.across * (maxX - minX), z: pin.z };
      return routeThrough(route, through, TURN_GAP / 2);
    };

    const changeRoute = () => {
      if (waypoints.length === 0) return;
      const { x, z } = pathAt(waypoints, startY + (endY - startY) * current);
      pin = { progress: current, across: (x - minX) / Math.max(1, maxX - minX), z };
      seed = newSeed();
      waypoints = layRoute();
    };

    const readTarget = () => {
      if (reducedMotion.matches) return REDUCED_MOTION_PROGRESS;
      const bottom = page.getBoundingClientRect().bottom + window.scrollY;
      return pageProgress(window.scrollY - startScroll, bottom - window.innerHeight - startScroll);
    };

    // Height follows scroll evenly, so the ball stays on screen; x comes from the path.
    const draw = () => {
      // No route yet (before the first layout, or after a failed one): nothing to draw.
      if (!scene || waypoints.length === 0) return;
      const y = startY + (endY - startY) * current;
      const { x, z } = pathAt(waypoints, y);
      scene.render(current, x, y, z);
      const box = page.getBoundingClientRect();
      const detail: BallPosition = { x: box.left + x, y: box.top + y, radius: ballRadius };
      window.dispatchEvent(new CustomEvent(BALL_MOVE_EVENT, { detail }));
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
      const next = followScroll(turn, window.scrollY, TURN_SLACK);
      if (next.direction !== turn.direction) changeRoute();
      turn = next;
      target = readTarget();
      if (rafId) return;
      lastFrame = 0;
      rafId = requestAnimationFrame(frame);
    };

    /** Lay out the path from the page's real size and jump to the right place. */
    const snap = () => {
      if (!scene) return;
      const { clientWidth: width, clientHeight: height } = page;
      if (!width || !height) return;
      const { radius, startHeight } = LAYOUTS.find((l) => width >= l.minWidth) ?? LAYOUTS[LAYOUTS.length - 1];
      const first = page.querySelectorAll<HTMLElement>(":scope > section")[1]; // the hero has no ball
      if (!first) return;
      // Until scrolled this far, the ball waits at the top of that section.
      startY = first.offsetTop + radius * 2;
      endY = height - Math.max(END_GAP, radius * 2);
      minX = radius;
      maxX = width - radius;
      waypoints = layRoute();
      startScroll = Math.max(0, page.getBoundingClientRect().top + window.scrollY + startY - window.innerHeight * startHeight);
      ballRadius = radius;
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
    // Three.js is heavy and the ball only appears below the hero: fetch it on the
    // first scroll/touch (or after a long idle) so it stays off the initial load.
    let started = false;
    const startLoad = () => {
      if (started) return;
      started = true;
      cleanupTriggers();
      void load();
    };
    const triggers = ["scroll", "pointerdown", "keydown", "touchstart"] as const;
    const fallback = window.setTimeout(startLoad, 10_000);
    function cleanupTriggers() {
      window.clearTimeout(fallback);
      for (const t of triggers) window.removeEventListener(t, startLoad);
    }
    for (const t of triggers) window.addEventListener(t, startLoad, { passive: true, once: true });
    if (window.scrollY > 0) startLoad();

    window.addEventListener("scroll", onScroll, { passive: true });
    reducedMotion.addEventListener("change", snap);

    return () => {
      disposed = true;
      cleanupTriggers();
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
