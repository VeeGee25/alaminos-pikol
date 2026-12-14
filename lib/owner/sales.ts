/**
 * The owner's sales report: which dates a period covers, how each booking
 * counts towards sales, the totals, and the CSV file. Pure, shared by the
 * Sales page, the download and tests.
 *
 * A booking counts on the Manila date it starts.
 */

import { addDaysToDateString, endOfMonthAhead, formatManila, manilaDateHourToUtc, manilaDateString, startOfManilaWeek } from "../time";

export const PERIODS = ["day", "week", "month", "year"] as const;
export type Period = (typeof PERIODS)[number];

export const PERIOD_LABELS: Record<Period, string> = { day: "Day", week: "Week", month: "Month", year: "Year" };

export interface PeriodRange {
  /** First Manila date included. */
  from: string;
  /** First Manila date after the period. */
  to: string;
  label: string;
}

export function parsePeriod(value: unknown): Period {
  return PERIODS.find((p) => p === value) ?? "day";
}

/** `value` when it is a real `YYYY-MM-DD` date, otherwise `fallback`. */
export function parseDate(value: unknown, fallback: string): string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return fallback;
  const d = new Date(`${value}T12:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== value ? fallback : value;
}

function dateLabel(date: string, fmt: string): string {
  return formatManila(manilaDateHourToUtc(date, 12), fmt);
}

export function periodRange(period: Period, date: string): PeriodRange {
  if (period === "day") {
    return { from: date, to: addDaysToDateString(date, 1), label: dateLabel(date, "EEEE, MMM d, yyyy") };
  }
  if (period === "week") {
    const from = startOfManilaWeek(manilaDateHourToUtc(date, 12));
    const last = addDaysToDateString(from, 6);
    return { from, to: addDaysToDateString(from, 7), label: `${dateLabel(from, "MMM d")} – ${dateLabel(last, "MMM d, yyyy")}` };
  }
  if (period === "month") {
    const from = `${date.slice(0, 7)}-01`;
    return { from, to: addDaysToDateString(endOfMonthAhead(date, 0), 1), label: dateLabel(date, "MMMM yyyy") };
  }
  const year = Number(date.slice(0, 4));
  return { from: `${year}-01-01`, to: `${year + 1}-01-01`, label: String(year) };
}

/**
 * paid: money confirmed. unpaid: played, not yet paid. upcoming: confirmed,
 * not yet played. sheet: a Google Sheets reservation, priced from the court's
 * rates; whether it has been paid isn't recorded. The rest carry no sales
 * amount: no-shows and venue-hosted Open Play (player fees aren't recorded).
 */
export type SaleStatus = "paid" | "unpaid" | "upcoming" | "no_show" | "open_play" | "sheet";

export const SALE_STATUS_LABELS: Record<SaleStatus, string> = {
  paid: "Paid",
  unpaid: "Unpaid",
  upcoming: "Upcoming",
  no_show: "No-show",
  open_play: "Open Play (fees not recorded)",
  sheet: "Google Sheets (payment not recorded)",
};

export function saleStatus(
  b: { paymentStatus: string; isNoShow: boolean; endsAt: string },
  now: Date,
): Exclude<SaleStatus, "sheet"> {
  if (b.paymentStatus === "paid") return "paid";
  if (b.isNoShow) return "no_show";
  if (b.paymentStatus === "not_applicable") return "open_play";
  return Date.parse(b.endsAt) <= now.getTime() ? "unpaid" : "upcoming";
}

export interface SaleLine {
  startsAt: string;
  endsAt: string;
  venueName: string;
  courtName: string;
  customer: string;
  hours: number;
  /** Null when the price isn't recorded. */
  amount: number | null;
  status: SaleStatus;
  paymentMethod: string;
}

export interface Totals {
  bookings: number;
  hours: number;
  paid: number;
  unpaid: number;
  upcoming: number;
  sheet: number;
  /** paid + unpaid + upcoming + sheet. */
  total: number;
}

export function totals(lines: SaleLine[]): Totals {
  // Added in centavos so long reports don't drift.
  const cents = { paid: 0, unpaid: 0, upcoming: 0, sheet: 0 };
  let hours = 0;
  for (const l of lines) {
    hours += l.hours;
    if (l.status === "paid" || l.status === "unpaid" || l.status === "upcoming" || l.status === "sheet") {
      cents[l.status] += Math.round((l.amount ?? 0) * 100);
    }
  }
  return {
    bookings: lines.length,
    hours,
    paid: cents.paid / 100,
    unpaid: cents.unpaid / 100,
    upcoming: cents.upcoming / 100,
    sheet: cents.sheet / 100,
    total: (cents.paid + cents.unpaid + cents.upcoming + cents.sheet) / 100,
  };
}

export interface Group extends Totals {
  label: string;
}

function groupBy(lines: SaleLine[], key: (l: SaleLine) => string, label: (key: string) => string): Group[] {
  const groups = new Map<string, SaleLine[]>();
  for (const l of lines) {
    const k = key(l);
    const group = groups.get(k);
    if (group) group.push(l);
    else groups.set(k, [l]);
  }
  return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, g]) => ({ label: label(k), ...totals(g) }));
}

export function byCourt(lines: SaleLine[]): Group[] {
  return groupBy(
    lines,
    (l) => `${l.venueName} · ${l.courtName}`,
    (k) => k,
  );
}

/** Per month for a year, per day otherwise. Only dates with bookings. */
export function byDate(lines: SaleLine[], period: Period): Group[] {
  return period === "year"
    ? groupBy(
        lines,
        (l) => manilaDateString(l.startsAt).slice(0, 7),
        (m) => dateLabel(`${m}-01`, "MMMM yyyy"),
      )
    : groupBy(
        lines,
        (l) => manilaDateString(l.startsAt),
        (d) => dateLabel(d, "EEE, MMM d"),
      );
}

function csvCell(value: string | number): string {
  if (typeof value === "number") return String(value);
  // Names come from players and sheets: keep a spreadsheet from running them as formulas.
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

/** The whole report as one CSV: totals, breakdowns, then every booking. */
export function salesCsv(lines: SaleLine[], period: Period, range: PeriodRange, venueLabel: string): string {
  const t = totals(lines);
  const header = ["Bookings", "Hours", "Paid (PHP)", "Unpaid (PHP)", "Upcoming (PHP)", "Google Sheets (PHP)", "Total sales (PHP)"];
  const figures = (g: Totals) => [g.bookings, g.hours, g.paid, g.unpaid, g.upcoming, g.sheet, g.total];
  const rows: Array<Array<string | number>> = [
    [`Sales report: ${PERIOD_LABELS[period].toLowerCase()}`],
    ["Period", range.label],
    ["Venue", venueLabel],
    [],
    ["Summary"],
    header,
    figures(t),
    [],
    [period === "year" ? "By month" : "By date", ...header],
    ...byDate(lines, period).map((g) => [g.label, ...figures(g)]),
    [],
    ["By court", ...header],
    ...byCourt(lines).map((g) => [g.label, ...figures(g)]),
    [],
    ["Bookings"],
    ["Date", "Start", "End", "Venue", "Court", "Name", "Hours", "Amount (PHP)", "Status", "Payment method"],
    ...lines.map((l) => [
      manilaDateString(l.startsAt),
      formatManila(l.startsAt, "h:mm a"),
      formatManila(l.endsAt, "h:mm a"),
      l.venueName,
      l.courtName,
      l.customer,
      l.hours,
      l.amount ?? "",
      SALE_STATUS_LABELS[l.status],
      l.paymentMethod,
    ]),
  ];
  // The byte order mark makes Excel read "·", "–" and "ñ" correctly.
  return `﻿${rows.map((r) => r.map(csvCell).join(",")).join("\r\n")}\r\n`;
}
