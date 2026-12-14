import { describe, expect, it } from "vitest";
import { manilaDateHourToUtc } from "../time";
import { byDate, periodRange, saleStatus, salesCsv, totals, type SaleLine } from "./sales";

function line(date: string, extra: Partial<SaleLine> = {}): SaleLine {
  return {
    startsAt: manilaDateHourToUtc(date, 17).toISOString(),
    endsAt: manilaDateHourToUtc(date, 18).toISOString(),
    venueName: "Kitchen Line",
    courtName: "Court 1",
    customer: "Rita",
    hours: 1,
    amount: 200,
    status: "paid",
    paymentMethod: "Pay at the venue",
    ...extra,
  };
}

describe("periodRange", () => {
  it("covers the day, Monday week, month and year around a date", () => {
    expect(periodRange("day", "2026-12-31")).toMatchObject({ from: "2026-12-31", to: "2027-01-01" });
    expect(periodRange("week", "2026-12-31")).toMatchObject({ from: "2026-12-28", to: "2027-01-04" });
    expect(periodRange("month", "2026-02-14")).toMatchObject({ from: "2026-02-01", to: "2026-03-01" });
    expect(periodRange("year", "2026-12-14")).toMatchObject({ from: "2026-01-01", to: "2027-01-01" });
  });
});

describe("sales totals", () => {
  const now = manilaDateHourToUtc("2026-12-14", 12);
  const past = manilaDateHourToUtc("2026-12-13", 18).toISOString();
  const future = manilaDateHourToUtc("2026-12-15", 18).toISOString();

  it("classifies a booking by payment and time", () => {
    const b = { paymentStatus: "unpaid", isNoShow: false, endsAt: past };
    expect(saleStatus(b, now)).toBe("unpaid");
    expect(saleStatus({ ...b, endsAt: future }, now)).toBe("upcoming");
    expect(saleStatus({ ...b, isNoShow: true }, now)).toBe("no_show");
    expect(saleStatus({ ...b, paymentStatus: "not_applicable" }, now)).toBe("open_play");
    expect(saleStatus({ ...b, paymentStatus: "paid", endsAt: future }, now)).toBe("paid");
  });

  it("leaves no-shows and unpriced reservations out of the money but counts their hours", () => {
    const t = totals([
      line("2026-12-01", { amount: 0.1 }),
      line("2026-12-02", { amount: 0.2, status: "unpaid" }),
      line("2026-12-03", { status: "upcoming" }),
      line("2026-12-04", { status: "no_show" }),
      line("2026-12-05", { status: "sheet", amount: null }),
      line("2026-12-06", { status: "sheet", amount: 150 }),
    ]);
    expect(t).toEqual({ bookings: 6, hours: 6, paid: 0.1, unpaid: 0.2, upcoming: 200, sheet: 150, total: 350.3 });
  });

  it("breaks a year down by month and shorter periods by day", () => {
    const lines = [line("2026-01-05"), line("2026-01-06"), line("2026-02-01")];
    expect(byDate(lines, "year").map((g) => [g.label, g.total])).toEqual([
      ["January 2026", 400],
      ["February 2026", 200],
    ]);
    expect(byDate(lines, "month")).toHaveLength(3);
  });
});

describe("salesCsv", () => {
  it("quotes commas and quotes, and disarms formulas", () => {
    const range = periodRange("day", "2026-12-14");
    const csv = salesCsv(
      [line("2026-12-14", { customer: "=HYPERLINK(1)" }), line("2026-12-14", { customer: 'Cruz, "Jo"' })],
      "day",
      range,
      "All venues",
    );
    expect(csv.startsWith("﻿Sales report: day")).toBe(true);
    expect(csv).toContain(",'=HYPERLINK(1),");
    expect(csv).toContain(',"Cruz, ""Jo""",');
    expect(csv).toContain("2,2,400,0,0,0,400");
  });
});
