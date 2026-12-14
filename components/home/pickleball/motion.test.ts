import { describe, expect, it } from "vitest";
import { damp, pageProgress, pathAt } from "./motion";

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
