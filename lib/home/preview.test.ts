import { describe, expect, it } from "vitest";
import type { CellState, WeekCell } from "../bookings/week";
import { dayTab, dayTabs, defaultDay, previewSlots, rateBands } from "./preview";

function cell(day: string, hour: number, state: CellState, rate: number | null = 200): WeekCell {
  return {
    slotStart: `${day}T${String(hour).padStart(2, "0")}:00:00.000Z`,
    day,
    hour,
    state,
    rate,
    isMine: false,
    closedReason: null,
    openPlayId: null,
    spotsLeft: null,
  };
}

describe("dayTab", () => {
  it("gives the weekday and date without time-zone drift", () => {
    expect(dayTab("2027-01-04")).toEqual({ day: "2027-01-04", weekday: "Mon", date: 4 });
  });
});

describe("dayTabs", () => {
  it("lists each day once, in order", () => {
    const cells = [cell("2027-01-04", 6, "available"), cell("2027-01-04", 7, "available"), cell("2027-01-05", 6, "available")];
    expect(dayTabs(cells).map((d) => d.weekday)).toEqual(["Mon", "Tue"]);
  });
});

describe("previewSlots", () => {
  it("skips past and closed-for-the-day hours and caps the count", () => {
    const cells = [
      cell("2027-01-04", 5, "outside", null),
      cell("2027-01-04", 6, "past"),
      cell("2027-01-04", 7, "available"),
      cell("2027-01-04", 8, "booked"),
      cell("2027-01-04", 9, "pending"),
      cell("2027-01-05", 7, "available"),
    ];
    expect(previewSlots(cells, "2027-01-04", 2).map((c) => c.hour)).toEqual([7, 8]);
  });
});

describe("defaultDay", () => {
  it("is the first day with a free hour", () => {
    const cells = [cell("2027-01-04", 22, "booked"), cell("2027-01-05", 6, "available")];
    expect(defaultDay(cells)).toBe("2027-01-05");
  });
  it("falls back to the first day, or null with no cells", () => {
    expect(defaultDay([cell("2027-01-04", 22, "booked")])).toBe("2027-01-04");
    expect(defaultDay([])).toBeNull();
  });
});

describe("rateBands", () => {
  it("merges consecutive hours with the same rate", () => {
    const cells = [
      cell("2027-01-04", 6, "past", 200),
      cell("2027-01-04", 7, "available", 200),
      cell("2027-01-04", 17, "available", 300),
      cell("2027-01-04", 18, "booked", 300),
      cell("2027-01-04", 19, "outside", null),
    ];
    expect(rateBands(cells, "2027-01-04")).toEqual(["6 AM–8 AM ₱200/hr", "5 PM–7 PM ₱300/hr"]);
  });
});
