import { describe, expect, it } from "vitest";
import { MAX_PITCH, MAX_TURN, scrollProgress, START, targetPose } from "./motion";

describe("phone motion", () => {
  it("measures progress from entering to leaving the screen", () => {
    expect(scrollProgress(800, 600, 800)).toBe(0);
    expect(scrollProgress(-600, 600, 800)).toBe(1);
    expect(scrollProgress(100, 600, 800)).toBe(0.5);
    expect(scrollProgress(5000, 600, 800)).toBe(0);
  });

  it("starts facing the top left, then turns as the page scrolls", () => {
    expect(targetPose(0, 0, 0)).toEqual(START);
    expect(START.yaw).toBeLessThan(0);
    expect(START.pitch).toBeLessThan(0);
    expect(targetPose(1, 0, 0).yaw).toBeGreaterThan(0);
  });

  it("never turns the screen out of view", () => {
    for (const p of [0, 1])
      for (const x of [-5, 5])
        for (const y of [-5, 5]) {
          const { yaw, pitch } = targetPose(p, x, y);
          expect(Math.abs(yaw)).toBeLessThanOrEqual(MAX_TURN);
          expect(Math.abs(pitch)).toBeLessThanOrEqual(MAX_PITCH);
        }
  });
});
