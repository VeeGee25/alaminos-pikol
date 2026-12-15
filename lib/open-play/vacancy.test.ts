import { describe, expect, it } from "vitest";
import type { WeekCell } from "../bookings/week";
import { vacantDays, vacantHoursFrom } from "./vacancy";

const cell = (day: string, hour: number, state: WeekCell["state"] = "available") => ({ day, hour, state }) as WeekCell;

const cells = [
  cell("2027-01-04", 8),
  cell("2027-01-04", 9),
  cell("2027-01-04", 10, "booked"),
  cell("2027-01-04", 22),
  cell("2027-01-04", 23),
  cell("2027-01-05", 0),
];

describe("vacantDays", () => {
  it("groups consecutive available hours per day and keeps full days", () => {
    expect(vacantDays(cells, "2027-01-04", 3)).toEqual([
      { date: "2027-01-04", ranges: [{ start: 8, end: 10 }, { start: 22, end: 24 }] },
      { date: "2027-01-05", ranges: [{ start: 0, end: 1 }] },
      { date: "2027-01-06", ranges: [] },
    ]);
  });
});

describe("vacantHoursFrom", () => {
  const days = vacantDays(cells, "2027-01-04", 3);
  it("counts to the end of the range, carrying past midnight", () => {
    expect(vacantHoursFrom(days, "2027-01-04", 9)).toBe(1);
    expect(vacantHoursFrom(days, "2027-01-04", 22)).toBe(3);
  });
  it("is zero for a taken hour or a day not listed", () => {
    expect(vacantHoursFrom(days, "2027-01-04", 10)).toBe(0);
    expect(vacantHoursFrom(days, "2027-02-01", 8)).toBe(0);
  });
});
