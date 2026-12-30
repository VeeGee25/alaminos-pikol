import { describe, expect, it, vi } from "vitest";
import { createShakeDetector } from "./shake";

function run(readings: Array<[number, number]>) {
  const onShake = vi.fn();
  const feed = createShakeDetector(onShake);
  for (const [x, at] of readings) feed(x, 0, 9.8, at);
  return onShake.mock.calls.length;
}

describe("createShakeDetector", () => {
  it("fires on a few hard jolts", () => {
    expect(run([[0, 0], [20, 100], [-20, 200], [20, 300]])).toBe(1);
  });
  it("ignores gentle movement and a single bump", () => {
    expect(run([[0, 0], [3, 100], [-3, 200], [25, 300], [25, 400]])).toBe(0);
  });
  it("ignores jolts spread far apart", () => {
    expect(run([[0, 0], [20, 100], [-20, 1500], [20, 3000]])).toBe(0);
  });
  it("rests after firing", () => {
    expect(run([[0, 0], [20, 100], [-20, 200], [20, 300], [-20, 400], [20, 500], [-20, 600]])).toBe(1);
  });
});
