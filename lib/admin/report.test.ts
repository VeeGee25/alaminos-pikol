import { describe, expect, it } from "vitest";
import { bucketFor, bucketStarts, parseReport } from "./report";

const TODAY = "2026-12-15";

describe("parseReport", () => {
  it("defaults to this month", () => {
    expect(parseReport({}, TODAY)).toMatchObject({ period: "month", from: "2026-12-01", to: "2026-12-31" });
  });

  it("includes both ends of a custom range, in either order", () => {
    const r = parseReport({ period: "custom", from: "2026-08-31", to: "2026-08-01" }, TODAY);
    expect(r).toMatchObject({ from: "2026-08-01", to: "2026-08-31" });
    expect(r.range.to).toBe("2026-09-01");
  });

  it("caps a very long custom range", () => {
    expect(parseReport({ period: "custom", from: "2000-01-01", to: TODAY }, TODAY).to).toBe("2003-01-02");
  });
});

describe("columns", () => {
  it("uses days, weeks or months by length", () => {
    expect(bucketFor(parseReport({ period: "week" }, TODAY).range)).toBe("day");
    expect(bucketFor(parseReport({ period: "month" }, TODAY).range)).toBe("week");
    expect(bucketFor(parseReport({ period: "year" }, TODAY).range)).toBe("month");
  });

  it("lists every column once", () => {
    expect(bucketStarts(parseReport({ period: "year" }, TODAY).range, "month")).toHaveLength(12);
    expect(bucketStarts({ from: "2026-12-01", to: "2026-12-15", label: "" }, "week")).toEqual([
      "2026-11-30",
      "2026-12-07",
      "2026-12-14",
    ]);
  });
});
