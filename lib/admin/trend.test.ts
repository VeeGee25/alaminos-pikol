import { describe, expect, it } from "vitest";
import { axisMax, weekChange } from "./trend";

describe("axisMax", () => {
  it("keeps a floor of 4 and rounds up to a clean number", () => {
    expect(axisMax([0, 0])).toBe(4);
    expect(axisMax([3, 8])).toBe(8);
    expect(axisMax([9])).toBe(10);
    expect(axisMax([130])).toBe(200);
  });
});

describe("weekChange", () => {
  it("reports percent, or a count when last week was empty", () => {
    expect(weekChange(24, 20)).toEqual({ direction: "up", text: "+20% from last week" });
    expect(weekChange(3, 0)).toEqual({ direction: "up", text: "+3 from last week" });
    expect(weekChange(1, 2)).toEqual({ direction: "down", text: "−50% from last week" });
    expect(weekChange(2, 2).direction).toBe("flat");
  });
});
