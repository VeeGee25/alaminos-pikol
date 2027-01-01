import { describe, expect, it } from "vitest";
import { defaultStart, fitsAt, groupByVenue, isRealDate, nearestStarts, parseSearchParams, searchHref, sortResults } from "./search";

// 2027-01-04 14:20 in Manila (06:20 UTC).
const NOW = new Date("2027-01-04T06:20:00Z");

describe("defaultStart", () => {
  it("is the next whole hour today", () => {
    expect(defaultStart(NOW)).toEqual({ date: "2027-01-04", start: 15 });
  });
  it("rolls over to tomorrow after 11 PM", () => {
    expect(defaultStart(new Date("2027-01-04T15:30:00Z"))).toEqual({ date: "2027-01-05", start: 0 });
  });
});

describe("parseSearchParams", () => {
  it("fills defaults", () => {
    expect(parseSearchParams({}, NOW)).toEqual({
      date: "2027-01-04",
      start: 15,
      hours: 1,
      setting: "any",
      lights: false,
      max: null,
      venue: null,
      sort: "price",
    });
  });
  it("reads valid values (the home search form's names)", () => {
    const p = parseSearchParams(
      { date: "2027-01-09", start: "18", hours: "2", setting: "indoor", lights: "1", max: "600", sort: "venue" },
      NOW,
    );
    expect(p).toMatchObject({ date: "2027-01-09", start: 18, hours: 2, setting: "indoor", lights: true, max: 600, sort: "venue" });
  });
  it("uses 6 PM for another day without a start", () => {
    expect(parseSearchParams({ date: "2027-01-09" }, NOW).start).toBe(18);
  });
  it("ignores bad values", () => {
    const p = parseSearchParams(
      { date: "2027-13-45", start: "25", hours: "40", setting: "roof", max: "-3", venue: "x'; drop", sort: "?" },
      NOW,
    );
    expect(p).toMatchObject({ date: "2027-01-04", start: 15, hours: 1, setting: "any", max: null, venue: null, sort: "price" });
  });
  it("takes the first of repeated params", () => {
    expect(parseSearchParams({ hours: ["3", "5"] }, NOW).hours).toBe(3);
  });
});

describe("searchHref", () => {
  it("round-trips", () => {
    const p = parseSearchParams({ date: "2027-01-09", start: "7", hours: "3", lights: "1", sort: "price_desc" }, NOW);
    expect(searchHref(p)).toBe("/search?date=2027-01-09&start=7&hours=3&lights=1&sort=price_desc");
  });
});

describe("sortResults", () => {
  const rows = [
    { total: 500, venue_name: "B", court_name: "1" },
    { total: 300, venue_name: "C", court_name: "1" },
    { total: 500, venue_name: "A", court_name: "2" },
  ];
  it("sorts by price, then name", () => {
    expect(sortResults(rows, "price").map((r) => r.venue_name)).toEqual(["C", "A", "B"]);
    expect(sortResults(rows, "price_desc").map((r) => r.venue_name)).toEqual(["A", "B", "C"]);
    expect(sortResults(rows, "venue").map((r) => r.venue_name)).toEqual(["A", "B", "C"]);
  });

  it("sorts by rating: best first, more reviews breaks ties, unrated last", () => {
    const rated = [
      { total: 300, venue_name: "Unrated", court_name: "1", avg_rating: null, review_count: 0 },
      { total: 500, venue_name: "Good", court_name: "1", avg_rating: 4.2, review_count: 3 },
      { total: 400, venue_name: "Best", court_name: "1", avg_rating: 4.8, review_count: 2 },
      { total: 450, venue_name: "Good busy", court_name: "1", avg_rating: 4.2, review_count: 9 },
    ];
    expect(sortResults(rated, "rating").map((r) => r.venue_name)).toEqual(["Best", "Good busy", "Good", "Unrated"]);
  });
});

describe("groupByVenue", () => {
  it("keeps venues in order of their first court and courts in sorted order", () => {
    const rows = [
      { venue_id: "b", court_name: "B2" },
      { venue_id: "a", court_name: "A1" },
      { venue_id: "b", court_name: "B1" },
      { venue_id: "a", court_name: "A2" },
    ];
    expect(groupByVenue(rows).map((g) => [g.venueId, g.courts.map((c) => c.court_name)])).toEqual([
      ["b", ["B2", "B1"]],
      ["a", ["A1", "A2"]],
    ]);
  });
  it("is empty for no results", () => {
    expect(groupByVenue([])).toEqual([]);
  });
});

describe("isRealDate", () => {
  it("rejects dates that don't exist", () => {
    expect(isRealDate("2027-02-28")).toBe(true);
    expect(isRealDate("2027-02-31")).toBe(false);
    expect(isRealDate("2027-13-01")).toBe(false);
    expect(parseSearchParams({ date: "2027-02-31" }, NOW).date).toBe("2027-01-04");
  });
});

describe("fitsAt and nearestStarts", () => {
  // Free 1-4 AM, 2 PM, 5-7 PM (hours 17, 18, 19).
  const free = new Set([1, 2, 3, 14, 17, 18, 19]);
  const cells = Array.from({ length: 24 }, (_, i) => ({ state: free.has(i) ? "available" : "booked" }));
  it("needs every hour of the window", () => {
    expect(fitsAt(cells, 17, 2)).toBe(true);
    expect(fitsAt(cells, 14, 2)).toBe(false);
    expect(fitsAt(cells, 23, 2)).toBe(false);
  });
  it("lists the nearest starts that fit, in time order", () => {
    expect(nearestStarts(cells, 15, 2, 2)).toEqual([17, 18]);
    expect(nearestStarts(cells, 0, 3, 6)).toEqual([1, 17]);
  });
});
