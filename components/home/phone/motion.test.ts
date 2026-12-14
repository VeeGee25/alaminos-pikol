import { describe, expect, it } from "vitest";
import { MAX_PITCH, MAX_TURN, scrollTurn, START, targetPose } from "./motion";

describe("phone motion", () => {
  it("holds the first pose while the phone is in view", () => {
    expect(scrollTurn(800, 600, 800)).toBe(0); // entering
    expect(scrollTurn(100, 600, 800)).toBe(0); // centred
    expect(scrollTurn(20, 600, 800)).toBe(0); // a bit past centre
  });

  it("finishes turning as the phone leaves", () => {
    expect(scrollTurn(-150, 600, 800)).toBeGreaterThan(0);
    expect(scrollTurn(-600, 600, 800)).toBe(1);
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
