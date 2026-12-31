import { describe, expect, it } from "vitest";
import type { CellState, WeekCell } from "../bookings/week";
import { cellStatusLabel, dayCells, dayTab, dayTabs, defaultDay, rateBands } from "./preview";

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

describe("dayCells", () => {
  it("returns every hour of the day with its index in the week", () => {
    const cells = [
      cell("2027-01-04", 0, "past"),
      cell("2027-01-04", 1, "outside", null),
      cell("2027-01-04", 2, "available"),
      cell("2027-01-05", 0, "available"),
    ];
    expect(dayCells(cells, "2027-01-04").map((c) => [c.cell.hour, c.index])).toEqual([
      [0, 0],
      [1, 1],
      [2, 2],
    ]);
  });
});

describe("cellStatusLabel", () => {
  it("names the states players see", () => {
    expect(cellStatusLabel("booked")).toBe("Booked");
    expect(cellStatusLabel("outside")).toBe("Not open");
    expect(cellStatusLabel("unavailable")).toBe("Not open");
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

  it("reads a rate that wraps midnight as one band", () => {
    const cells = [0, 1, 5, 6, 22, 23].map((h) => cell("2027-01-04", h, "available", 300));
    expect(rateBands(cells, "2027-01-04")).toEqual(["5 AM–7 AM ₱300/hr", "10 PM–2 AM (next day) ₱300/hr"]);
  });
});
