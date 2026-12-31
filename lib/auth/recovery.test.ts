import { describe, expect, it } from "vitest";
import { cameFromEmailLink } from "./recovery";

describe("cameFromEmailLink", () => {
  const now = 1_000_000;

  it("allows a recent emailed-link session", () => {
    expect(cameFromEmailLink([{ method: "otp", timestamp: now - 60 }], now)).toBe(true);
  });

  it("refuses password and OAuth sessions", () => {
    expect(cameFromEmailLink([{ method: "password", timestamp: now }], now)).toBe(false);
    expect(cameFromEmailLink([{ method: "oauth", timestamp: now }], now)).toBe(false);
  });

  it("refuses an old link session, and a missing claim", () => {
    expect(cameFromEmailLink([{ method: "otp", timestamp: now - 3601 }], now)).toBe(false);
    expect(cameFromEmailLink(undefined, now)).toBe(false);
  });
});
