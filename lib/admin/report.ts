/** The admin report's date range and table columns. Pure, shared by the page, the download and tests. */

import { PERIODS, periodRange, parseDate, type PeriodRange } from "../owner/sales";
import { addDaysToDateString, formatManila, manilaDateHourToUtc, startOfManilaWeek } from "../time";

export type ReportPeriod = "week" | "month" | "year" | "custom";
export const REPORT_PERIODS: Array<[ReportPeriod, string]> = [
  ["week", "Week"],
  ["month", "Month"],
  ["year", "Year"],
  ["custom", "Custom range"],
];

/** Longest custom range, so the table stays a usable width. */
const MAX_DAYS = 366 * 3;

export interface Report {
  period: ReportPeriod;
  range: PeriodRange;
  /** The date a week, month or year is picked by. */
  date: string;
  /** First and last dates included. */
  from: string;
  to: string;
}

const label = (date: string, fmt: string) => formatManila(manilaDateHourToUtc(date, 12), fmt);

export function parseReport(params: Record<string, unknown>, today: string): Report {
  const period = REPORT_PERIODS.find(([p]) => p === params.period)?.[0] ?? "month";
  const date = parseDate(params.date, today);
  if (period !== "custom") {
    const range = periodRange(PERIODS.find((p) => p === period)!, date);
    return { period, range, date, from: range.from, to: addDaysToDateString(range.to, -1) };
  }
  let from = parseDate(params.from, `${today.slice(0, 7)}-01`);
  let to = parseDate(params.to, today);
  if (from > to) [from, to] = [to, from];
  const latest = addDaysToDateString(from, MAX_DAYS - 1);
  if (to > latest) to = latest;
  const range = { from, to: addDaysToDateString(to, 1), label: `${label(from, "MMM d, yyyy")} – ${label(to, "MMM d, yyyy")}` };
  return { period, range, date, from, to };
}

export type Bucket = "day" | "week" | "month";

/** Days for up to two weeks, weeks for up to three months, months beyond. */
export function bucketFor({ from, to }: PeriodRange): Bucket {
  const days = (Date.parse(to) - Date.parse(from)) / 86_400_000;
  return days <= 14 ? "day" : days <= 93 ? "week" : "month";
}

/** The column a Manila date falls in, as that column's first date. */
export function bucketOf(date: string, bucket: Bucket): string {
  if (bucket === "month") return `${date.slice(0, 7)}-01`;
  return bucket === "week" ? startOfManilaWeek(manilaDateHourToUtc(date, 12)) : date;
}

export function bucketStarts(range: PeriodRange, bucket: Bucket): string[] {
  const starts: string[] = [];
  for (let d = range.from; d < range.to; d = addDaysToDateString(d, 1)) {
    const start = bucketOf(d, bucket);
    if (starts.at(-1) !== start) starts.push(start);
  }
  return starts;
}

export function bucketLabel(start: string, bucket: Bucket): string {
  return label(start, bucket === "month" ? "MMM yyyy" : "MMM d");
}
