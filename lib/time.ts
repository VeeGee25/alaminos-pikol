/**
 * Asia/Manila time helpers.
 *
 * The DB stores `timestamptz` (UTC instants). Everything shown to users, and
 * every open-hours / rate lookup, uses the Asia/Manila wall clock. Manila has
 * no DST (fixed UTC+8), but we still go through date-fns-tz so the code reads
 * as "convert to zone" rather than "add 8 hours".
 *
 * Conventions:
 * - A "date string" is a Manila calendar date, `YYYY-MM-DD`.
 * - Weekdays are 0–6 with 0 = Sunday, matching Postgres `extract(dow ...)`.
 * - Hours are 0–23 (a slot starting at that hour); `24` is accepted as an
 *   end boundary and rolls over to 00:00 of the next day.
 */
import { addDays, addHours, parseISO } from "date-fns";
import { formatInTimeZone, fromZonedTime, toZonedTime } from "date-fns-tz";
import { TIMEZONE } from "./config";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export interface HourSlot {
  /** UTC instant the slot starts. */
  startsAt: Date;
  /** UTC instant the slot ends (startsAt + 1h). */
  endsAt: Date;
  /** Manila calendar date of the slot start. */
  date: string;
  /** Manila weekday of the slot start (0 = Sunday). */
  weekday: Weekday;
  /** Manila hour of the slot start (0–23). */
  hour: number;
}

function assertDateString(dateStr: string): void {
  if (!DATE_RE.test(dateStr) || Number.isNaN(parseISO(dateStr).getTime())) {
    throw new Error(`Invalid date string: ${dateStr}`);
  }
}

/** Current instant (a plain Date; format it with formatManila). */
export function nowInManila(): Date {
  return new Date();
}

/**
 * A Date whose local fields (getHours etc.) show the Manila wall clock.
 * Use only for display math with date-fns; never send it to the DB.
 */
export function toManila(date: Date): Date {
  return toZonedTime(date, TIMEZONE);
}

/** Format an instant in Asia/Manila, e.g. formatManila(d, "EEE, MMM d · h:mm a"). */
export function formatManila(date: Date | string | number, fmt: string): string {
  return formatInTimeZone(date, TIMEZONE, fmt);
}

/** Manila calendar date (`YYYY-MM-DD`) of an instant. */
export function manilaDateString(date: Date | string | number): string {
  return formatInTimeZone(date, TIMEZONE, "yyyy-MM-dd");
}

/** Manila hour (0–23) of an instant. */
export function manilaHour(date: Date | string | number): number {
  return Number(formatInTimeZone(date, TIMEZONE, "H"));
}

/** Manila weekday (0 = Sunday … 6 = Saturday) of an instant. */
export function manilaWeekday(date: Date | string | number): Weekday {
  // ISO day: 1 = Monday … 7 = Sunday → 7 % 7 = 0 for Sunday.
  return (Number(formatInTimeZone(date, TIMEZONE, "i")) % 7) as Weekday;
}

/** Weekday (0 = Sunday) of a Manila date string. */
export function weekdayOfDateString(dateStr: string): Weekday {
  assertDateString(dateStr);
  return manilaWeekday(manilaDateHourToUtc(dateStr, 12));
}

/**
 * UTC instant for a Manila date at a whole hour (0–24). Hour 24 means 00:00
 * of the following day.
 */
export function manilaDateHourToUtc(dateStr: string, hour: number): Date {
  assertDateString(dateStr);
  if (!Number.isInteger(hour) || hour < 0 || hour > 24) {
    throw new Error(`Hour must be an integer 0–24, got ${hour}`);
  }
  const midnight = fromZonedTime(`${dateStr}T00:00:00`, TIMEZONE);
  return addHours(midnight, hour);
}

/** Add whole days to a Manila date string. */
export function addDaysToDateString(dateStr: string, days: number): string {
  assertDateString(dateStr);
  return manilaDateString(addDays(manilaDateHourToUtc(dateStr, 12), days));
}

/**
 * First day (Manila date string) of the week containing `date`.
 * Weeks start on Monday by default.
 */
export function startOfManilaWeek(
  date: Date | string | number,
  weekStartsOn: Weekday = 1,
): string {
  const dateStr = manilaDateString(date);
  const weekday = weekdayOfDateString(dateStr);
  const diff = (weekday - weekStartsOn + 7) % 7;
  return addDaysToDateString(dateStr, -diff);
}

/** Manila date strings for the 7 days starting at `weekStart`. */
export function weekDates(weekStart: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDaysToDateString(weekStart, i));
}

/**
 * One slot per hour starting at `startsAt` (must be on the hour). Works across
 * midnight: each slot carries its own Manila date/weekday/hour, so a 23:00–01:00
 * booking yields Monday 23:00 and Tuesday 00:00.
 */
export function hourlySlots(startsAt: Date, hours: number): HourSlot[] {
  if (!Number.isInteger(hours) || hours < 1) {
    throw new Error(`Hours must be a positive integer, got ${hours}`);
  }
  if (startsAt.getUTCMinutes() !== 0 || startsAt.getUTCSeconds() !== 0 || startsAt.getUTCMilliseconds() !== 0) {
    throw new Error("Slots must start on the hour");
  }
  return Array.from({ length: hours }, (_, i) => {
    const slotStart = addHours(startsAt, i);
    return {
      startsAt: slotStart,
      endsAt: addHours(slotStart, 1),
      date: manilaDateString(slotStart),
      weekday: manilaWeekday(slotStart),
      hour: manilaHour(slotStart),
    };
  });
}

/** "06:00", "24:00" style label for a whole hour. */
export function hourLabel(hour: number): string {
  return `${String(hour).padStart(2, "0")}:00`;
}

/** Last day (Manila date string) of the month after `dateStr`'s month. */
export function endOfNextMonth(dateStr: string): string {
  return endOfMonthAhead(dateStr, 1);
}

/** Last day of the month `months` after the date's month (0 = this month). */
export function endOfMonthAhead(dateStr: string, months: number): string {
  assertDateString(dateStr);
  const [y, m] = dateStr.split("-").map(Number);
  // Day 0 of the following month = last day of the target month.
  return new Date(Date.UTC(y, m + months, 0)).toISOString().slice(0, 10);
}

export interface WindowPreset {
  label: string;
  /** Last bookable Manila date, `YYYY-MM-DD`. */
  until: string;
}

/** Quick booking-window choices for owners, counted from `today` (Manila date). */
export function bookingWindowPresets(today: string): WindowPreset[] {
  return [
    { label: "2 weeks", until: addDaysToDateString(today, 13) },
    { label: "4 weeks", until: addDaysToDateString(today, 27) },
    { label: "Rest of this month", until: endOfMonthAhead(today, 0) },
    { label: "Through next month", until: endOfMonthAhead(today, 1) },
    { label: "2 more months", until: endOfMonthAhead(today, 2) },
    { label: "3 more months", until: endOfMonthAhead(today, 3) },
    { label: "6 more months", until: endOfMonthAhead(today, 6) },
  ];
}
