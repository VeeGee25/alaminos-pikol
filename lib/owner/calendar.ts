/**
 * Owner calendar model: one column per court (day view) or per day (week and
 * month views), one row per hour. Hour states come from get_court_week; the owner's
 * own booking rows are laid over them so each booked hour carries the player
 * and a link. Pure, shared by the page and tests.
 */

import type { BookingStatus, PaymentStatus } from "../bookings/status";
import type { CellState, WeekCell } from "../bookings/week";
import { addDaysToDateString, endOfMonthAhead, manilaDateHourToUtc, startOfManilaWeek } from "../time";

export interface CalBooking {
  id: string;
  courtId: string;
  /** UTC ISO instants. */
  startsAt: string;
  endsAt: string;
  /** Effective status (an expired pending request counts as auto-accepted). */
  status: BookingStatus;
  playerName: string | null;
  isOpenPlay: boolean;
  paymentStatus: PaymentStatus;
  /** Reserved outside the app: no booking page or payment record. */
  isExternal?: boolean;
  /** The sheet's note on an outside reservation. */
  note?: string | null;
  /** Added by the owner from the calendar; can be removed there. */
  isWalkIn?: boolean;
}

export interface GridCell {
  slotStart: string;
  hour: number;
  state: CellState;
  rate: number | null;
  closedReason: string | null;
  booking: CalBooking | null;
  /** First hour of the booking in this column: show its details here. */
  isBookingStart: boolean;
}

export interface GridColumn {
  key: string;
  /** Column heading (court name, or weekday + date). */
  label: string;
  sublabel?: string;
  /** The court this column shows. */
  courtId: string;
  /** Exactly 24 cells, hour 0–23. */
  cells: GridCell[];
}

/**
 * The 24 cells of one court on one Manila date, with bookings attached.
 * `weekCells` may hold the whole week; only `date`'s hours are used.
 */
export function buildColumnCells(weekCells: WeekCell[], date: string, courtId: string, bookings: CalBooking[]): GridCell[] {
  const own = bookings
    .filter((b) => b.courtId === courtId)
    .map((b) => ({ b, from: Date.parse(b.startsAt), to: Date.parse(b.endsAt) }));
  const byHour = new Map(weekCells.filter((c) => c.day === date).map((c) => [c.hour, c]));

  let previous: CalBooking | null = null;
  return Array.from({ length: 24 }, (_, hour) => {
    const c = byHour.get(hour);
    const slotStart = c?.slotStart ?? "";
    const t = Date.parse(slotStart);
    const booking = c ? (own.find((o) => t >= o.from && t < o.to)?.b ?? null) : null;
    const cell: GridCell = {
      slotStart,
      hour,
      state: c?.state ?? "outside",
      rate: c?.rate ?? null,
      closedReason: c?.closedReason ?? null,
      booking,
      isBookingStart: !!booking && booking.id !== previous?.id,
    };
    previous = booking;
    return cell;
  });
}

/**
 * Hours worth showing: from the earliest to the latest hour that is open
 * (has a rate) or booked in any column. Past hours keep their rate, so past
 * days show their real opening hours. Falls back to 6 AM–10 PM when nothing
 * is open.
 */
export function visibleHours(columns: GridColumn[]): number[] {
  let first = 24;
  let last = -1;
  for (const col of columns) {
    for (const c of col.cells) {
      if (c.rate !== null || c.booking || c.state === "closed") {
        first = Math.min(first, c.hour);
        last = Math.max(last, c.hour);
      }
    }
  }
  if (last < 0) {
    first = 6;
    last = 21;
  }
  return Array.from({ length: last - first + 1 }, (_, i) => first + i);
}

export type CellKind = "booking" | "external" | "pending" | "open_play" | "closed" | "available" | "unavailable" | "outside" | "past";

/** What a cell shows, from the owner's point of view. */
export function cellKind(c: GridCell): CellKind {
  if (c.booking) {
    if (c.booking.isExternal) return "external";
    if (c.booking.status === "pending") return "pending";
    return c.booking.isOpenPlay ? "open_play" : "booking";
  }
  if (c.state === "closed") return "closed";
  if (c.state === "past") return c.rate === null ? "outside" : "past";
  if (c.state === "available") return "available";
  if (c.state === "outside") return "outside";
  // A booked hour we couldn't match to a row (shouldn't happen for owners).
  if (c.state === "booked" || c.state === "pending" || c.state === "open_play") return "booking";
  return "unavailable";
}

/** Bookings (not hours) shown in the grid, by kind, for the summary line. */
export function countBookings(columns: GridColumn[]): { confirmed: number; pending: number; openPlay: number } {
  const seen = new Set<string>();
  const out = { confirmed: 0, pending: 0, openPlay: 0 };
  for (const col of columns) {
    for (const c of col.cells) {
      if (!c.booking || !c.isBookingStart) continue;
      // A booking past midnight starts again in the next day's column: count it once.
      if (seen.has(c.booking.id)) continue;
      seen.add(c.booking.id);
      if (c.booking.status === "pending") out.pending++;
      else if (c.booking.isOpenPlay) out.openPlay++;
      else out.confirmed++;
    }
  }
  return out;
}

export interface MonthRange {
  /** First and last Manila date of the month. */
  first: string;
  last: string;
  /** The Monday of every week row the month touches. */
  weekStarts: string[];
}

/** The month containing `date`, padded out to whole Monday–Sunday weeks. */
export function monthRange(date: string): MonthRange {
  const first = `${date.slice(0, 7)}-01`;
  const last = endOfMonthAhead(date, 0);
  const weekStarts: string[] = [];
  for (let d = startOfManilaWeek(manilaDateHourToUtc(first, 12)); d <= last; d = addDaysToDateString(d, 7)) {
    weekStarts.push(d);
  }
  return { first, last, weekStarts };
}

/** The 1st of the month `months` away from the date's month. */
export function shiftMonth(date: string, months: number): string {
  return `${endOfMonthAhead(date, months).slice(0, 7)}-01`;
}

export interface DaySummary {
  /** The first cell of each booking on this day, in time order. */
  entries: GridCell[];
  bookedHours: number;
  /** Closed for every hour it would otherwise open. */
  closed: boolean;
}

/** One month-view day, from that day's 24 cells. */
export function summarizeDay(cells: GridCell[]): DaySummary {
  const entries = cells.filter((c) => c.booking && c.isBookingStart);
  const bookedHours = cells.filter((c) => c.booking).length;
  const closed =
    bookedHours === 0 && cells.some((c) => c.state === "closed") && !cells.some((c) => c.state === "available");
  return { entries, bookedHours, closed };
}
