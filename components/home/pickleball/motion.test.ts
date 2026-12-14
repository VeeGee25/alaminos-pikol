import { describe, expect, it } from "vitest";
import { damp, followScroll, pageProgress, pathAt, randomRoute, routeThrough, seededRandom } from "./motion";

describe("pageProgress", () => {
  it("runs from 0 to 1 and clamps outside", () => {
    expect(pageProgress(0, 2000)).toBe(0);
    expect(pageProgress(1000, 2000)).toBe(0.5);
    expect(pageProgress(3000, 2000)).toBe(1);
    expect(pageProgress(100, 0)).toBe(0);
  });
});

describe("pathAt", () => {
  const points = [
    { y: 100, x: 900, z: 0 },
    { y: 300, x: 900, z: 0 },
    { y: 500, x: 100, z: 1 },
  ];

  it("holds the ends and eases between waypoints", () => {
    expect(pathAt(points, 0).x).toBe(900);
    expect(pathAt(points, 200).x).toBe(900);
    expect(pathAt(points, 400)).toEqual({ x: 500, z: 0.5 });
    expect(pathAt(points, 900).x).toBe(100);
  });
});

describe("damp", () => {
  it("moves the same distance at any frame rate", () => {
    const once = damp(0, 1, 0.1, 1000 / 30);
    const twice = damp(damp(0, 1, 0.1, 1000 / 60), 1, 0.1, 1000 / 60);
    expect(once).toBeCloseTo(twice);
  });

  it("works in both directions and settles exactly", () => {
    expect(damp(1, 0, 0.1, 16)).toBeLessThan(1);
    let value = 0;
    for (let i = 0; i < 300; i++) value = damp(value, 1, 0.1, 16);
    expect(value).toBe(1);
  });
});

describe("randomRoute", () => {
  const options = { startY: 500, endY: 5000, minX: 50, maxX: 950, gap: 450, minSwing: 0.25, edgeChance: 0.5, depth: 0.35 };
  const route = (seed: number) => randomRoute(seededRandom(seed), options);

  it("covers the whole flight inside the bounds, always moving sideways", () => {
    const points = route(1);
    expect(points[0].y).toBe(500);
    expect(points.at(-1)!.y).toBeGreaterThanOrEqual(5000);
    points.forEach((p, i) => {
      expect(p.x).toBeGreaterThanOrEqual(50);
      expect(p.x).toBeLessThanOrEqual(950);
      expect(Math.abs(p.z)).toBeLessThanOrEqual(0.35);
      if (i) expect(Math.abs(p.x - points[i - 1].x)).toBeGreaterThanOrEqual(224.9);
    });
  });

  it("reaches both edges", () => {
    const xs = route(1).map((p) => p.x);
    expect(xs).toContain(50);
    expect(xs).toContain(950);
  });

  it("repeats for the same seed and differs for another", () => {
    expect(route(1)).toEqual(route(1));
    expect(route(2)).not.toEqual(route(1));
  });
});

describe("routeThrough", () => {
  it("passes through the ball's position and clears nearby waypoints", () => {
    const points = [
      { y: 100, x: 0, z: 0 },
      { y: 480, x: 900, z: 0 },
      { y: 900, x: 100, z: 0 },
    ];
    const bent = routeThrough(points, { y: 500, x: 300, z: 0.2 }, 200);
    expect(bent.map((p) => p.y)).toEqual([100, 500, 900]);
    expect(pathAt(bent, 500)).toEqual({ x: 300, z: 0.2 });
  });
});

describe("followScroll", () => {
  it("turns round only after scrolling back past the slack", () => {
    const down = followScroll({ direction: 1, extreme: 0 }, 500, 24);
    expect(down).toEqual({ direction: 1, extreme: 500 });
    expect(followScroll(down, 490, 24)).toEqual(down);
    const up = followScroll(down, 400, 24);
    expect(up).toEqual({ direction: -1, extreme: 400 });
    expect(followScroll(up, 450, 24).direction).toBe(1);
  });
});
