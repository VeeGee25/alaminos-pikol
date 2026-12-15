/**
 * Vacant hours of a court by day, for the owner's "Host a session" form.
 * "Available" cells from get_court_week are exactly the hours the database
 * will accept. Pure, shared by the page, the form and tests.
 */

import type { WeekCell } from "../bookings/week";
import { addDaysToDateString } from "../time";

/** Days listed in the form: the first week, then the rest on request. */
export const VACANCY_DAYS = 14;

/** Consecutive vacant hours, `start` to `end` (0–24) on one Manila date. */
export interface VacantRange {
  start: number;
  end: number;
}

export interface VacantDay {
  date: string;
  ranges: VacantRange[];
}

/** `days` days from `from`, each with its vacant ranges (possibly none). */
export function vacantDays(cells: WeekCell[], from: string, days = VACANCY_DAYS): VacantDay[] {
  const free = new Set(cells.filter((c) => c.state === "available").map((c) => `${c.day} ${c.hour}`));
  return Array.from({ length: days }, (_, i) => {
    const date = addDaysToDateString(from, i);
    const ranges: VacantRange[] = [];
    for (let hour = 0; hour < 24; hour++) {
      if (!free.has(`${date} ${hour}`)) continue;
      const last = ranges[ranges.length - 1];
      if (last?.end === hour) last.end = hour + 1;
      else ranges.push({ start: hour, end: hour + 1 });
    }
    return { date, ranges };
  });
}

/** Vacant hours in a row from `date` at `hour`, carrying on past midnight. */
export function vacantHoursFrom(days: VacantDay[], date: string, hour: number): number {
  let i = days.findIndex((d) => d.date === date);
  let range = days[i]?.ranges.find((r) => hour >= r.start && hour < r.end);
  if (!range) return 0;
  let total = range.end - hour;
  while (range?.end === 24) {
    range = days[++i]?.ranges.find((r) => r.start === 0);
    total += range?.end ?? 0;
  }
  return total;
}
