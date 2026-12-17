import { describe, expect, it } from "vitest";
import {
  venueSchedule,
  groupedHours,
  daysLabel,
  describeGaps,
  expandRates,
  fromStoredHours,
  groupRates,
  hoursSummary,
  isOpen24x7,
  pricingGaps,
  rangeLabel,
  rateLegend,
  toStoredHours,
  validateRules,
  validateWeek,
  type RateRule,
  type StoredRange,
  type WeekHours,
} from "./schedule";
import { endOfNextMonth } from "./time";

const every = (start: number, end: number): StoredRange[] =>
  [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, start, end }));

const rule = (days: number[], start: number, end: number, rate: number, label = ""): RateRule => ({
  key: `${days}-${start}`,
  days,
  start,
  end,
  rate,
  label,
});

describe("hours: editor ⇄ storage", () => {
  it("splits an overnight range at midnight", () => {
    const week: WeekHours = [[], [], [], [], [], [{ start: 18, end: 26 }], []];
    expect(toStoredHours(week)).toEqual([
      { weekday: 5, start: 18, end: 24 },
      { weekday: 6, start: 0, end: 2 },
    ]);
  });

  it("wraps Saturday night into Sunday", () => {
    const week: WeekHours = [[], [], [], [], [], [], [{ start: 20, end: 27 }]];
    expect(toStoredHours(week)).toEqual([
      { weekday: 0, start: 0, end: 3 },
      { weekday: 6, start: 20, end: 24 },
    ]);
  });

  it("round-trips the San Jose late-weekend schedule", () => {
    const stored: StoredRange[] = [
      ...[0, 1, 2, 3, 4].map((weekday) => ({ weekday, start: 6, end: 22 })),
      { weekday: 5, start: 6, end: 24 },
      { weekday: 6, start: 6, end: 24 },
      { weekday: 6, start: 0, end: 2 },
      { weekday: 0, start: 0, end: 2 },
    ];
    const week = fromStoredHours(stored);
    expect(week[5]).toEqual([{ start: 6, end: 26 }]);
    expect(week[6]).toEqual([{ start: 6, end: 26 }]);
    expect(week[0]).toEqual([{ start: 6, end: 22 }]);
    expect(toStoredHours(week)).toEqual(toStoredHours(fromStoredHours(toStoredHours(week))));
  });

  it("keeps a 24-hour day whole and doesn't join it", () => {
    const week = fromStoredHours(every(0, 24));
    expect(week.every((d) => d.length === 1 && d[0].start === 0 && d[0].end === 24)).toBe(true);
  });

  it("merges touching ranges", () => {
    const week = fromStoredHours([
      { weekday: 1, start: 6, end: 12 },
      { weekday: 1, start: 12, end: 18 },
    ]);
    expect(week[1]).toEqual([{ start: 6, end: 18 }]);
  });
});

describe("validation", () => {
  it("flags overlaps caused by the previous night", () => {
    const week: WeekHours = [[], [], [], [], [], [{ start: 18, end: 26 }], [{ start: 0, end: 24 }]];
    expect(validateWeek(week)).toEqual([expect.stringContaining("Saturday")]);
  });

  it("flags reversed and too-long ranges", () => {
    expect(validateWeek([[{ start: 10, end: 9 }], [], [], [], [], [], []])[0]).toMatch(/after opening/);
    expect(validateWeek([[{ start: 1, end: 30 }], [], [], [], [], [], []])[0]).toMatch(/24 hours/);
  });

  it("flags overlapping rate rules", () => {
    const errors = validateRules([rule([1, 2], 6, 18, 200), rule([2], 17, 24, 300)]);
    expect(errors).toEqual(["Tuesday: two rates cover the same hour."]);
  });

  it("accepts touching rate rules", () => {
    expect(validateRules([rule([1], 6, 17, 200), rule([1], 17, 24, 300)])).toEqual([]);
  });
});

describe("rates", () => {
  it("expands and regroups rules", () => {
    const rules = [rule([0, 1, 2, 3, 4, 5, 6], 6, 17, 200, "Day"), rule([0, 6], 17, 24, 350)];
    const regrouped = groupRates(expandRates(rules));
    expect(regrouped.map((r) => [r.days.sort(), r.start, r.end, r.rate, r.label])).toEqual([
      [[0, 1, 2, 3, 4, 5, 6], 6, 17, 200, "Day"],
      [[0, 6], 17, 24, 350, ""],
    ]);
  });

  it("splits a rate that runs past midnight and regroups it", () => {
    const rules = [rule([5, 6], 18, 26, 400, "Night")];
    expect(validateRules(rules)).toEqual([]);
    const stored = expandRates(rules);
    expect(stored.map((r) => [r.weekday, r.start, r.end])).toEqual([
      [0, 0, 2],
      [5, 18, 24],
      [6, 0, 2],
      [6, 18, 24],
    ]);
    const regrouped = groupRates(stored);
    expect(regrouped.map((r) => [r.days.sort(), r.start, r.end, r.rate])).toEqual([[[5, 6], 18, 26, 400]]);
  });

  it("flags an overnight rate that collides with the next day's rate", () => {
    expect(validateRules([rule([5], 18, 26, 400), rule([6], 0, 3, 200)])).toEqual(["Saturday: two rates cover the same hour."]);
  });

  it("finds pricing gaps across two bands", () => {
    const hours = every(6, 22);
    const rates = expandRates([rule([0, 1, 2, 3, 4, 5, 6], 6, 17, 200)]);
    const gaps = pricingGaps(hours, rates);
    expect(gaps).toHaveLength(35);
    expect(describeGaps(gaps)[0]).toBe("Sun 5 PM–10 PM");
  });

  it("has no gaps for a priced 24/7 court", () => {
    const rates = expandRates([
      rule([0, 1, 2, 3, 4, 5, 6], 0, 6, 250),
      rule([0, 1, 2, 3, 4, 5, 6], 6, 17, 200),
      rule([0, 1, 2, 3, 4, 5, 6], 17, 24, 300),
    ]);
    expect(pricingGaps(every(0, 24), rates)).toEqual([]);
    expect(isOpen24x7(every(0, 24))).toBe(true);
    expect(isOpen24x7(every(6, 24))).toBe(false);
  });
});

describe("labels", () => {
  it("formats ranges and days", () => {
    expect(rangeLabel(6, 17)).toBe("6 AM–5 PM");
    expect(rangeLabel(18, 26)).toBe("6 PM–2 AM (next day)");
    expect(rangeLabel(0, 24)).toBe("Open 24 hours");
    expect(daysLabel([1, 2, 3, 4, 5])).toBe("Mon–Fri");
    expect(daysLabel([0, 6])).toBe("Sat–Sun");
    expect(daysLabel([0, 1, 2, 3, 4, 5, 6])).toBe("Every day");
    expect(daysLabel([3, 1])).toBe("Mon, Wed");
  });

  it("summarizes hours Monday-first", () => {
    const s = hoursSummary([...every(6, 22).filter((r) => r.weekday !== 0)]);
    expect(s[0]).toEqual({ weekday: 1, label: "6 AM–10 PM" });
    expect(s[6]).toEqual({ weekday: 0, label: "Closed" });
  });

  it("builds a rate legend", () => {
    const legend = rateLegend(expandRates([rule([0, 1, 2, 3, 4, 5, 6], 17, 24, 300, "Night")]));
    expect(legend).toEqual([{ days: "Every day", range: "5 PM–12 AM", rate: "₱300/hr", label: "Night" }]);
  });
});

describe("endOfNextMonth", () => {
  it("handles year and leap-year boundaries", () => {
    expect(endOfNextMonth("2026-12-09")).toBe("2027-01-31");
    expect(endOfNextMonth("2028-01-15")).toBe("2028-02-29");
    expect(endOfNextMonth("2026-03-31")).toBe("2026-04-30");
  });
});

describe("groupedHours", () => {
  it("collapses identical days into Every day", () => {
    const hours = [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, start: 0, end: 24 }));
    expect(groupedHours(hours)).toEqual([{ days: "Every day", label: "Open 24 hours" }]);
  });

  it("groups weekday and weekend runs", () => {
    const hours = [
      ...[1, 2, 3, 4, 5].map((weekday) => ({ weekday, start: 16, end: 24 })),
      { weekday: 6, start: 8, end: 24 },
      { weekday: 0, start: 8, end: 24 },
    ];
    expect(groupedHours(hours)).toEqual([
      { days: "Mon–Fri", label: "4 PM–12 AM" },
      { days: "Sat–Sun", label: "8 AM–12 AM" },
    ]);
  });
});

describe("venueSchedule", () => {
  const hours = [{ weekday: 1, start: 6, end: 22 }];
  const rates = [{ weekday: 1, start: 6, end: 22, rate: 200, label: null }];
  const court = (over: Partial<{ is_active: boolean; bookable_until: string | null; hours: typeof hours; rates: typeof rates }> = {}) => ({
    is_active: true,
    bookable_until: "2027-01-31",
    hours,
    rates,
    ...over,
  });

  it("uses the shared schedule when every court matches", () => {
    const v = venueSchedule([court(), court({ hours: [...hours], rates: [{ ...rates[0], rate: "200" as unknown as number }] })]);
    expect(v.hours).toEqual(hours);
    expect(v.scheduleMixed).toBe(false);
    expect(v.windowMixed).toBe(false);
    expect(v.bookableUntil).toBe("2027-01-31");
  });

  it("prefers an active court with hours and flags differences", () => {
    const other = [{ weekday: 2, start: 8, end: 20 }];
    const v = venueSchedule([court({ is_active: false, hours: other }), court()]);
    expect(v.hours).toEqual(hours);
    expect(v.scheduleMixed).toBe(true);
  });

  it("takes the latest booking window and flags mixed windows", () => {
    const v = venueSchedule([court({ bookable_until: null }), court({ bookable_until: "2027-03-31" })]);
    expect(v.bookableUntil).toBe("2027-03-31");
    expect(v.windowMixed).toBe(true);
  });

  it("handles a venue without courts", () => {
    expect(venueSchedule([])).toMatchObject({ hours: [], rates: [], bookableUntil: null, scheduleMixed: false });
  });
});
