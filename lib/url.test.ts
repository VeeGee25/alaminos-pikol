import { describe, expect, it } from "vitest";
import { withParams } from "./url";

describe("withParams", () => {
  it("sets and removes values without breaking the rest of the address", () => {
    expect(withParams("/owner/bookings?payment=sent&tab=past", { payment: "confirmed" })).toBe(
      "/owner/bookings?payment=confirmed&tab=past",
    );
    expect(withParams("/owner/bookings?decided=accepted", { decided: null })).toBe("/owner/bookings");
  });
});
