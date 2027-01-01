/**
 * The owner's sales report: which dates a period covers, how each booking
 * counts towards sales, and the totals. Pure, shared by the Sales page, the
 * download and tests.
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
 * not yet played. sheet: a Google Sheets reservation not yet played, priced from
 * the court's rates; once it ends it counts as paid. The rest carry no sales
 * amount: no-shows and venue-hosted Open Play (player fees aren't recorded).
 */
export type SaleStatus = "paid" | "unpaid" | "upcoming" | "no_show" | "open_play" | "sheet";

export const SALE_STATUS_LABELS: Record<SaleStatus, string> = {
  paid: "Paid",
  unpaid: "Unpaid",
  upcoming: "Upcoming",
  no_show: "No-show",
  open_play: "Open Play (fees not recorded)",
  sheet: "Google Sheets (upcoming)",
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

/** The sheet doesn't record payment, so a reservation is paid once it has been played. */
export function sheetStatus(endsAt: string, now: Date): "paid" | "sheet" {
  return Date.parse(endsAt) <= now.getTime() ? "paid" : "sheet";
}

export interface SaleLine {
  startsAt: string;
  endsAt: string;
  venueId?: string;
  venueName: string;
  courtName: string;
  customer: string;
  hours: number;
  /** Null when the price isn't recorded. */
  amount: number | null;
  status: SaleStatus;
  paymentMethod: string;
  /** Counted as paid because it was played; no payment was recorded (Google Sheets, walk-ins). */
  unrecorded?: boolean;
  /** Unpaid, with a GCash proof waiting for the owner. */
  awaitingReview?: boolean;
  /** The GCash reference of a confirmed proof. */
  reference?: string | null;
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
  /** The part of `paid` with no payment recorded. */
  unrecorded: number;
  /** The part of `unpaid` waiting for the owner's review. */
  review: number;
  /** Lines that add no money: no-shows and venue-hosted Open Play. */
  noAmount: number;
}

export function totals(lines: SaleLine[]): Totals {
  // Added in centavos so long reports don't drift.
  const cents = { paid: 0, unpaid: 0, upcoming: 0, sheet: 0 };
  let hours = 0;
  let unrecorded = 0;
  let review = 0;
  let noAmount = 0;
  for (const l of lines) {
    hours += l.hours;
    if (l.unrecorded) unrecorded += Math.round((l.amount ?? 0) * 100);
    if (l.awaitingReview) review += Math.round((l.amount ?? 0) * 100);
    if (l.status === "no_show" || l.status === "open_play") noAmount += 1;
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
    unrecorded: unrecorded / 100,
    review: review / 100,
    noAmount,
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
