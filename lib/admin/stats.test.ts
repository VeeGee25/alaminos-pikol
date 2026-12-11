import { describe, expect, it } from "vitest";
import { buildStatsTable, weekStarts, type StatRow } from "./stats";

const row = (venue: string, week: string, bookings: number, extra: Partial<StatRow> = {}): StatRow => ({
  venue_id: venue,
  venue_name: venue.toUpperCase(),
  week_start: week,
  bookings,
  hours: bookings * 2,
  cancelled: 0,
  no_shows: 0,
  paid_amount: 0,
  ...extra,
});

describe("weekStarts", () => {
  it("lists Mondays oldest first, ending with the current week", () => {
    expect(weekStarts("2026-12-07", 3)).toEqual(["2026-11-23", "2026-11-30", "2026-12-07"]);
  });

  it("crosses a year boundary", () => {
    expect(weekStarts("2027-01-04", 2)).toEqual(["2026-12-28", "2027-01-04"]);
  });
});

describe("buildStatsTable", () => {
  const weeks = ["2026-11-30", "2026-12-07"];

  it("fills missing weeks with zeros and totals each venue", () => {
    const t = buildStatsTable([row("a", "2026-12-07", 3, { paid_amount: 600, cancelled: 1 })], weeks);
    expect(t.venues).toHaveLength(1);
    expect(t.venues[0].weeks.map((c) => c.bookings)).toEqual([0, 3]);
    expect(t.venues[0].total).toEqual({ bookings: 3, hours: 6, cancelled: 1, noShows: 0, paid: 600 });
  });

  it("lists busiest venues first, then by name", () => {
    const t = buildStatsTable(
      [row("b", "2026-11-30", 1), row("a", "2026-11-30", 1), row("c", "2026-12-07", 5)],
      weeks,
    );
    expect(t.venues.map((v) => v.venueId)).toEqual(["c", "a", "b"]);
  });

  it("adds venues with no bookings as zero rows", () => {
    const t = buildStatsTable([row("a", "2026-12-07", 2)], weeks, [
      { id: "a", name: "A" },
      { id: "z", name: "Zed" },
    ]);
    expect(t.venues.map((v) => [v.venueId, v.total.bookings])).toEqual([
      ["a", 2],
      ["z", 0],
    ]);
  });

  it("sums per week across venues", () => {
    const t = buildStatsTable([row("a", "2026-11-30", 1), row("b", "2026-11-30", 2), row("b", "2026-12-07", 4)], weeks);
    expect(t.weekTotals.map((c) => c.bookings)).toEqual([3, 4]);
    expect(t.total.bookings).toBe(7);
    expect(t.total.hours).toBe(14);
  });

  it("ignores rows outside the weeks shown and accepts numeric strings", () => {
    const t = buildStatsTable(
      [row("a", "2026-01-05", 9), { ...row("a", "2026-12-07", 0), bookings: "2" as unknown as number, paid_amount: "250.50" as unknown as number }],
      weeks,
    );
    expect(t.total.bookings).toBe(2);
    expect(t.total.paid).toBe(250.5);
  });
});
