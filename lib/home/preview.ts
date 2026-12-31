/**
 * Home page booking card: shapes one court's week (get_court_week cells) into
 * day tabs, a day's 24 hours and that day's price bands. Pure, shared by the
 * card and tests.
 */
import { hour12, peso } from "../schedule";
import type { CellState, WeekCell } from "../bookings/week";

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

/** One day's hours (12 AM–11 PM) with each cell's index in the week, for selection. */
export function dayCells(cells: WeekCell[], day: string): Array<{ cell: WeekCell; index: number }> {
  const out: Array<{ cell: WeekCell; index: number }> = [];
  cells.forEach((cell, index) => {
    if (cell.day === day) out.push({ cell, index });
  });
  return out;
}

/** The first day with a free hour, else the first day. */
export function defaultDay(cells: WeekCell[]): string | null {
  return cells.find((c) => c.state === "available")?.day ?? cells[0]?.day ?? null;
}

/** Short status under the hour for anything that isn't free. */
export function cellStatusLabel(state: CellState): string {
  switch (state) {
    case "pending":
      return "Pending";
    case "booked":
      return "Booked";
    case "open_play":
      return "Open Play";
    case "closed":
      return "Closed";
    case "past":
      return "Past";
    default:
      return "Not open";
  }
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
  // A rate running to midnight and on from 12 AM is one night: "5 AM–2 AM (next day)".
  const first = bands[0];
  const last = bands[bands.length - 1];
  if (bands.length > 1 && first.start === 0 && last.end === 24 && first.rate === last.rate) {
    bands.shift();
    last.end = 24 + first.end;
  }
  return bands.map((b) => `${hour12(b.start)}–${hour12(b.end % 24)}${b.end > 24 ? " (next day)" : ""} ${peso(b.rate)}/hr`);
}
