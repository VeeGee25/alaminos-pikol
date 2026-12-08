import { describe, expect, it } from "vitest";
import { slugify } from "./slug";

describe("slugify", () => {
  it.each([
    ["Lucap Bayside Courts!", "lucap-bayside-courts"],
    ["  Pañgasinan  Pickle  ", "pangasinan-pickle"],
    ["Court #1 — Indoor", "court-1-indoor"],
    ["!!!", "venue"],
  ])("%s → %s", (input, expected) => {
    expect(slugify(input)).toBe(expected);
  });

  it("matches the DB slug format", () => {
    expect(slugify("A".repeat(100))).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });
});
