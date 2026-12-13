import { describe, expect, it } from "vitest";
import {
  bookingWindowPresets,
  endOfMonthAhead,
  addDaysToDateString,
  formatManila,
  hourlySlots,
  hourLabel,
  manilaDateHourToUtc,
  manilaDateString,
  manilaHour,
  manilaWeekday,
  startOfManilaWeek,
  weekDates,
  weekdayOfDateString,
} from "./time";

describe("manilaDateHourToUtc", () => {
  it("converts a Manila wall-clock hour to UTC (+8)", () => {
    expect(manilaDateHourToUtc("2026-12-07", 6).toISOString()).toBe("2026-12-06T22:00:00.000Z");
    expect(manilaDateHourToUtc("2026-12-07", 0).toISOString()).toBe("2026-12-06T16:00:00.000Z");
  });

  it("rolls hour 24 over to the next day's midnight", () => {
    expect(manilaDateHourToUtc("2026-12-07", 24).toISOString()).toBe(
      manilaDateHourToUtc("2026-12-08", 0).toISOString(),
    );
  });

  it("rejects bad input", () => {
    expect(() => manilaDateHourToUtc("2026-13-40", 1)).toThrow();
    expect(() => manilaDateHourToUtc("2026-12-07", 25)).toThrow();
    expect(() => manilaDateHourToUtc("2026-12-07", 1.5)).toThrow();
  });
});

describe("Manila date/weekday of an instant", () => {
  it("uses the Manila date when it differs from the UTC date", () => {
    // 2026-12-07T17:30Z is already 01:30 on Tuesday 2026-12-08 in Manila.
    const d = new Date("2026-12-07T17:30:00Z");
    expect(manilaDateString(d)).toBe("2026-12-08");
    expect(manilaHour(d)).toBe(1);
    expect(manilaWeekday(d)).toBe(2); // Tuesday
  });

  it("maps Sunday to 0 like Postgres dow", () => {
    expect(weekdayOfDateString("2026-12-06")).toBe(0); // Sunday
    expect(weekdayOfDateString("2026-12-12")).toBe(6); // Saturday
  });

  it("formats in Asia/Manila", () => {
    expect(formatManila(new Date("2026-12-07T10:00:00Z"), "yyyy-MM-dd HH:mm")).toBe("2026-12-07 18:00");
  });
});

describe("weeks", () => {
  it("starts weeks on Monday by default", () => {
    expect(startOfManilaWeek(manilaDateHourToUtc("2026-12-10", 9))).toBe("2026-12-07");
    expect(startOfManilaWeek(manilaDateHourToUtc("2026-12-13", 23))).toBe("2026-12-07"); // Sunday late
  });

  it("supports Sunday-start weeks", () => {
    expect(startOfManilaWeek(manilaDateHourToUtc("2026-12-10", 9), 0)).toBe("2026-12-06");
  });

  it("lists 7 dates across a month boundary", () => {
    expect(weekDates("2026-12-28")).toEqual([
      "2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03",
    ]);
    expect(addDaysToDateString("2026-12-31", 1)).toBe("2027-01-01");
  });
});

describe("hourlySlots", () => {
  it("crosses midnight with each hour on its own Manila weekday", () => {
    // Monday 2026-12-07 23:00 → Tuesday 01:00
    const slots = hourlySlots(manilaDateHourToUtc("2026-12-07", 23), 2);
    expect(slots.map((s) => [s.date, s.weekday, s.hour])).toEqual([
      ["2026-12-07", 1, 23],
      ["2026-12-08", 2, 0],
    ]);
    expect(slots[1].endsAt.toISOString()).toBe(manilaDateHourToUtc("2026-12-08", 1).toISOString());
  });

  it("covers a full 24 hours", () => {
    const slots = hourlySlots(manilaDateHourToUtc("2026-12-07", 0), 24);
    expect(slots.map((s) => s.hour)).toEqual(Array.from({ length: 24 }, (_, i) => i));
    expect(new Set(slots.map((s) => s.date))).toEqual(new Set(["2026-12-07"]));
  });

  it("rejects slots not on the hour or empty ranges", () => {
    expect(() => hourlySlots(new Date("2026-12-07T10:30:00Z"), 1)).toThrow();
    expect(() => hourlySlots(manilaDateHourToUtc("2026-12-07", 1), 0)).toThrow();
  });
});

describe("hourLabel", () => {
  it("pads hours", () => {
    expect(hourLabel(6)).toBe("06:00");
    expect(hourLabel(24)).toBe("24:00");
  });
});

describe("endOfMonthAhead", () => {
  it("is the last day of this or a later month", () => {
    expect(endOfMonthAhead("2026-12-13", 0)).toBe("2026-12-31");
    expect(endOfMonthAhead("2026-12-13", 2)).toBe("2027-02-28");
    expect(endOfMonthAhead("2027-11-30", 3)).toBe("2028-02-29");
  });
});

describe("bookingWindowPresets", () => {
  it("counts weeks inclusively and months to their last day", () => {
    const p = bookingWindowPresets("2026-12-13");
    expect(p.map((x) => x.until)).toEqual([
      "2026-12-26",
      "2027-01-09",
      "2026-12-31",
      "2027-01-31",
      "2027-02-28",
      "2027-03-31",
      "2027-06-30",
    ]);
  });
});
