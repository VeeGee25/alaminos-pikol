import { describe, expect, it } from "vitest";
import { notificationLook, notificationTime } from "./display";

describe("notificationTime", () => {
  // Thu Dec 10 2026, 9:30 PM in Manila.
  const now = new Date("2026-12-10T21:30:00+08:00");

  it("uses relative times for the last few hours", () => {
    expect(notificationTime("2026-12-10T21:29:40+08:00", now)).toBe("Just now");
    expect(notificationTime("2026-12-10T21:05:00+08:00", now)).toBe("25 min ago");
    expect(notificationTime("2026-12-10T18:00:00+08:00", now)).toBe("3 h ago");
  });

  it("uses Manila days for older ones", () => {
    expect(notificationTime("2026-12-10T08:15:00+08:00", now)).toBe("Today, 8:15 AM");
    // 11 PM Manila on the 9th is still "yesterday" though it's the 9th in UTC too.
    expect(notificationTime("2026-12-09T23:00:00+08:00", now)).toBe("Yesterday, 11:00 PM");
    // 7 AM Manila on the 10th is the 9th in UTC: still today.
    expect(notificationTime("2026-12-09T23:00:00Z", now)).toBe("Today, 7:00 AM");
    expect(notificationTime("2026-12-02T16:05:00+08:00", now)).toBe("Dec 2, 4:05 PM");
  });
});

describe("notificationLook", () => {
  it("marks requests as needing attention and cancellations as errors", () => {
    expect(notificationLook("booking_request").tone).toBe("pending");
    expect(notificationLook("booking_cancelled_by_owner").tone).toBe("error");
    expect(notificationLook("booking_reminder").icon).toBe("clock");
  });
});
