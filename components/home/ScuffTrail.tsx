"use client";

import { useEffect, useRef } from "react";
import { drawGrain, grind, type Grain, type Point } from "./court/draw";
import { BALL_MOVE_EVENT, type BallPosition } from "./pickleball/config";

/** The page is marked on canvases this tall (px), made only where the ball goes. */
const TILE_HEIGHT = 1024;
/** Residue wears away a little this often (ms), for this long after the last mark on a tile. */
const FADE_EVERY = 250;
const FADE_FOR = 30_000;

interface Tile {
  top: number;
  ctx: CanvasRenderingContext2D;
  marked: number;
}

/**
 * The residue the ball grinds off along its flight, over the whole of the parent.
 * Place it just before the ball so that the ball rolls on top. Purely decorative.
 */
export function ScuffTrail() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = ref.current;
    const air = root?.querySelector("canvas");
    const sky = air?.getContext("2d");
    if (!root || !air || !sky) return;

    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    const tiles = new Map<number, Tile>();
    let width = root.clientWidth;
    let grains: Grain[] = []; // still in the air, in page coordinates
    let last: Point | undefined; // where the ball last marked the page
    let rafId = 0;
    let previous = 0;
    let faded = 0;
    let lastMark = 0;

    const tileAt = (index: number) => {
      let tile = tiles.get(index);
      if (!tile) {
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = TILE_HEIGHT;
        const top = index * TILE_HEIGHT;
        canvas.style.cssText = `position:absolute;left:0;top:${top}px`;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        ctx.setTransform(1, 0, 0, 1, 0, -top); // draw in page coordinates
        root.prepend(canvas);
        tile = { top, ctx, marked: 0 };
        tiles.set(index, tile);
      }
      return tile;
    };

    const frame = (now: number) => {
      const dt = Math.min(now - previous, 50);
      previous = now;
      const box = root.getBoundingClientRect();
      sky.clearRect(0, 0, air.width, air.height);
      sky.save();
      sky.translate(box.left, box.top);
      grains = grains.filter((g) => {
        g.x += g.vx * dt;
        g.y += g.vy * dt;
        g.life -= dt;
        if (g.life > 0) {
          drawGrain(sky, g);
          return true;
        }
        const tile = tiles.get(Math.floor(g.y / TILE_HEIGHT));
        if (tile) drawGrain(tile.ctx, g); // landed: it stays with the rest
        return false;
      });
      sky.restore();
      if (now - faded > FADE_EVERY) {
        faded = now;
        for (const { ctx, top, marked } of tiles.values()) {
          if (now - marked > FADE_FOR) continue;
          ctx.globalCompositeOperation = "destination-out";
          ctx.fillStyle = "rgb(0 0 0 / 0.025)";
          ctx.fillRect(0, top, width, TILE_HEIGHT);
          ctx.globalCompositeOperation = "source-over";
        }
      }
      rafId = grains.length || now - lastMark < FADE_FOR ? requestAnimationFrame(frame) : 0;
    };

    const onBall = (e: Event) => {
      if (still.matches) return;
      const { x, y, radius } = (e as CustomEvent<BallPosition>).detail;
      const box = root.getBoundingClientRect();
      const to = { x: x - box.left, y: y - box.top };
      const from = last ?? to;
      const travelled = Math.hypot(to.x - from.x, to.y - from.y);
      // Wait for a few pixels of travel, so slow movement doesn't pile up.
      if (last && travelled < 4) return;
      last = to;
      if (travelled > 300) return; // a jump, not a roll

      const size = radius * 1.2;
      const now = performance.now();
      const first = Math.max(0, Math.floor((Math.min(from.y, to.y) - size) / TILE_HEIGHT));
      const final = Math.floor((Math.max(from.y, to.y) + size) / TILE_HEIGHT);
      // A stroke across a join is drawn on both tiles; its loose grit only once.
      for (let index = first; index <= final; index++) {
        const tile = tileAt(index);
        if (!tile) continue;
        tile.marked = now;
        const thrown = grind(tile.ctx, from, to, size);
        if (index === first) grains.push(...thrown);
      }
      lastMark = now;
      if (!rafId) {
        previous = now;
        rafId = requestAnimationFrame(frame);
      }
    };

    const sizeAir = () => {
      air.width = window.innerWidth;
      air.height = window.innerHeight;
    };
    // A new width moves the whole route, so start with a clean page.
    const observer = new ResizeObserver(() => {
      if (root.clientWidth === width) return;
      width = root.clientWidth;
      for (const { ctx } of tiles.values()) ctx.canvas.remove();
      tiles.clear();
      grains = [];
      last = undefined;
    });

    sizeAir();
    observer.observe(root);
    window.addEventListener("resize", sizeAir);
    window.addEventListener(BALL_MOVE_EVENT, onBall);
    return () => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
      window.removeEventListener("resize", sizeAir);
      window.removeEventListener(BALL_MOVE_EVENT, onBall);
      for (const { ctx } of tiles.values()) ctx.canvas.remove();
    };
  }, []);

  return (
    <div ref={ref} aria-hidden="true" className="pointer-events-none absolute inset-0 z-[1] overflow-hidden max-md:opacity-40">
      <canvas className="fixed inset-0" />
    </div>
  );
}
