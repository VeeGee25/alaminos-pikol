/**
 * Home page booking card: shapes one court's week (get_court_week cells) into
 * day tabs, the next open hours of a day and that day's price bands. Pure,
 * shared by the card and tests.
 */
import { hour12, peso } from "../schedule";
import type { WeekCell } from "../bookings/week";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export interface DayTab {
  /** Manila date `YYYY-MM-DD`. */
  day: string;
  weekday: string;
  date: number;
}

/** Weekday and day of month for a `YYYY-MM-DD` date (no time zone involved). */
export function dayTab(day: string): DayTab {
  const [y, m, d] = day.split("-").map(Number);
  return { day, weekday: WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()], date: d };
}

/** The seven days of the week, in order. */
export function dayTabs(cells: WeekCell[]): DayTab[] {
  return [...new Set(cells.map((c) => c.day))].map(dayTab);
}

/** Hours the court is open (anything but outside hours, unavailable or already past). */
function isShown(c: WeekCell): boolean {
  return c.state !== "outside" && c.state !== "unavailable" && c.state !== "past";
}

/** The next `max` open hours of a day, in order. */
export function previewSlots(cells: WeekCell[], day: string, max = 9): WeekCell[] {
  return cells.filter((c) => c.day === day && isShown(c)).slice(0, max);
}

/** The first day with a free hour, else the first day. */
export function defaultDay(cells: WeekCell[]): string | null {
  return cells.find((c) => c.state === "available")?.day ?? cells[0]?.day ?? null;
}

/** "6 AM–5 PM ₱200/hr" bands for a day's priced hours (past hours included, so the day reads whole). */
export function rateBands(cells: WeekCell[], day: string): string[] {
  const priced = cells.filter((c) => c.day === day && c.rate !== null && c.state !== "outside" && c.state !== "unavailable");
  const bands: Array<{ start: number; end: number; rate: number }> = [];
  for (const c of priced) {
    const last = bands[bands.length - 1];
    if (last && last.end === c.hour && last.rate === c.rate) last.end = c.hour + 1;
    else bands.push({ start: c.hour, end: c.hour + 1, rate: c.rate as number });
  }
  return bands.map((b) => `${hour12(b.start)}–${hour12(b.end)} ${peso(b.rate)}/hr`);
}
