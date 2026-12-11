import { describe, expect, it } from "vitest";
import { formatRating, reviewCountLabel, reviewEligibility } from "./display";

const now = new Date("2027-01-04T10:00:00Z");
const base = {
  status: "accepted" as const,
  endsAt: "2027-01-04T09:00:00Z",
  isNoShow: false,
  paymentStatus: "paid" as const,
  hasReview: false,
};

describe("reviewEligibility", () => {
  it("allows a confirmed booking that has ended", () => {
    expect(reviewEligibility(base, now)).toBe("can_review");
    expect(reviewEligibility({ ...base, status: "auto_accepted", paymentStatus: "unpaid" }, now)).toBe("can_review");
  });
  it("waits until the booking ends", () => {
    expect(reviewEligibility({ ...base, endsAt: "2027-01-04T11:00:00Z" }, now)).toBe("not_yet");
  });
  it("refuses no-shows, cancelled bookings and the owner's own sessions", () => {
    expect(reviewEligibility({ ...base, isNoShow: true }, now)).toBe("no_show");
    expect(reviewEligibility({ ...base, status: "cancelled_by_owner" }, now)).toBe("none");
    expect(reviewEligibility({ ...base, paymentStatus: "not_applicable" }, now)).toBe("none");
  });
  it("allows one review per booking", () => {
    expect(reviewEligibility({ ...base, hasReview: true }, now)).toBe("reviewed");
  });
});

describe("labels", () => {
  it("formats ratings and counts", () => {
    expect(formatRating(4.25)).toBe("4.3");
    expect(formatRating("4.0")).toBe("4.0");
    expect(formatRating(null)).toBeNull();
    expect(reviewCountLabel(0)).toBe("No reviews yet");
    expect(reviewCountLabel(1)).toBe("1 review");
    expect(reviewCountLabel(12)).toBe("12 reviews");
  });
});
