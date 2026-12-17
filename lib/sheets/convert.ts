/**
 * Turns an owner's own schedule (any tab laid out as a list, with its own column
 * names) into rows of the Reservations template. No AI: columns are found by
 * their header words, dates and times are read in the common ways people write
 * them. Anything it can't read is counted, not guessed.
 */
import type { SheetsClient } from "./google";
import { text, TAB_NAME, type Cell } from "./parse";
import { SheetError } from "./setup";

const MAX_SOURCE_ROWS = 5000;
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

export interface ConvertedRow {
  date: string; // YYYY-MM-DD
  start_hour: number;
  end_hour: number; // 1-24
  court: string;
  name: string;
  notes: string;
}

export interface ConvertResult {
  rows: ConvertedRow[];
  /** Rows that looked like bookings but couldn't be read (first few, for the owner). */
  skipped: string[];
  tabsUsed: string[];
  tabsIgnored: string[];
}

type Role = "date" | "start" | "end" | "time" | "court" | "name" | "notes";

/** The header words that mean each column. The first column to match a role wins. */
function roleOf(header: string): Role | null {
  const h = header.toLowerCase().replace(/[^a-z ]/g, " ").trim();
  if (!h) return null;
  if (/\b(date|day|petsa)\b/.test(h)) return "date";
  if (/\bcourt\b|\bcrt\b/.test(h)) return "court";
  if (/\b(start|from|time in|begin)\b/.test(h)) return "start";
  if (/\b(end|until|time out|finish)\b/.test(h) || h === "to") return "end";
  if (/\b(time|hours?|schedule|slot)\b/.test(h)) return "time";
  if (/\b(name|player|booked|reserved|customer|client|guest)\b/.test(h)) return "name";
  if (/\b(notes?|remarks?|contacts?|details?|comments?)\b/.test(h)) return "notes";
  return null;
}

function parseDate(raw: string, fallbackYear: number): string | null {
  const s = raw.trim();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
  if (m) return iso(+m[1], +m[2], +m[3]);
  // 5/19/2026 or 5/19/26 or 5/19: month first, as Sheets shows it in English.
  m = /^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2,4}))?$/.exec(s);
  if (m) return iso(m[3] ? (+m[3] < 100 ? 2000 + +m[3] : +m[3]) : fallbackYear, +m[1], +m[2]);
  // May 19, 2026 / Tue, May 19 / 19 May 2026
  const words = s.toLowerCase().replace(/,/g, " ");
  const month = MONTHS.findIndex((mo) => new RegExp(`\\b${mo}[a-z]*\\b`).test(words));
  if (month >= 0) {
    const nums = words.match(/\d+/g)?.map(Number) ?? [];
    const year = nums.find((n) => n >= 1000);
    const day = nums.find((n) => n >= 1 && n <= 31);
    if (day) return iso(year ?? fallbackYear, month + 1, day);
  }
  return null;
}

function iso(y: number, mo: number, d: number): string | null {
  if (y < 2000 || y > 2099 || mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCMonth() !== mo - 1) return null;
  return date.toISOString().slice(0, 10);
}

/** Hour and minutes from "5:00 AM", "5pm", "17:00", "5". */
function parseTime(raw: string): { hour: number; minute: number } | null {
  const m = /^(\d{1,2})(?::(\d{2}))?\s*([ap]\.?m?\.?|nn|mn)?$/i.exec(raw.trim().replace(/\s+/g, " "));
  if (!m) return null;
  let hour = +m[1];
  const minute = m[2] ? +m[2] : 0;
  const suffix = m[3]?.toLowerCase().replace(/\./g, "");
  if (minute > 59) return null;
  if (suffix === "nn") return hour === 12 ? { hour: 12, minute } : null;
  if (suffix === "mn") return hour === 12 ? { hour: 0, minute } : null;
  if (suffix) {
    if (hour < 1 || hour > 12) return null;
    hour = (hour % 12) + (suffix.startsWith("p") ? 12 : 0);
  } else if (hour > 24) return null;
  return { hour, minute };
}

type Time = { hour: number; minute: number };

/** "5:00 AM - 7:00 AM", "5-7pm", "5pm to 7pm". A missing AM/PM on the start follows the end. */
function parseRange(raw: string): [Time, Time] | null {
  const parts = raw.split(/\s*(?:-|–|—|to)\s*/i).filter(Boolean);
  if (parts.length !== 2) return null;
  const end = parseTime(parts[1]);
  if (!end) return null;
  let start = parseTime(parts[0]);
  if (!start) {
    const suffix = /([ap])\.?m?\.?$/i.exec(parts[1].trim())?.[1];
    start = suffix ? parseTime(`${parts[0].trim()}${suffix}m`) : null;
    if (start && start.hour * 60 + start.minute >= end.hour * 60 + end.minute) start = { hour: start.hour - 12, minute: start.minute };
  }
  return start ? [start, end] : null;
}

const normCourt = (s: string) => s.toLowerCase().replace(/\bcourt\b/g, "").replace(/[^a-z0-9]+/g, " ").trim();

function matchCourt(raw: string, courts: string[]): string | null {
  const n = normCourt(raw);
  if (!n) return null;
  const exact = courts.find((c) => normCourt(c) === n);
  if (exact) return exact;
  // "1" or "Court 1" when the venue has one court ending in that number.
  const tail = courts.filter((c) => normCourt(c).split(" ").pop() === n);
  return tail.length === 1 ? tail[0] : null;
}

/** The row numbers (0-based) of the header and each column's role, if the tab looks like a booking list. */
function findLayout(rows: Cell[][]): { header: number; cols: Partial<Record<Role, number>> } | null {
  for (let r = 0; r < Math.min(rows.length, 12); r++) {
    const cols: Partial<Record<Role, number>> = {};
    rows[r].forEach((c, i) => {
      const role = roleOf(text(c));
      if (role && cols[role] === undefined) cols[role] = i;
    });
    const hasTimes = (cols.start !== undefined && cols.end !== undefined) || cols.time !== undefined;
    if (cols.date !== undefined && hasTimes && cols.name !== undefined) return { header: r, cols };
  }
  return null;
}

function convertTab(rows: Cell[][], tab: string, courts: string[], skipped: string[]): ConvertedRow[] | null {
  const layout = findLayout(rows);
  if (!layout) return null;
  const { header, cols } = layout;
  const out: ConvertedRow[] = [];
  const year = new Date().getFullYear();
  const cell = (r: Cell[], role: Role) => (cols[role] === undefined ? "" : text(r[cols[role]!]));
  const skip = (n: number, why: string) => {
    if (skipped.length < 8) skipped.push(`${tab}, row ${n}: ${why}`);
  };

  for (let i = header + 1; i < rows.length; i++) {
    const r = rows[i];
    const n = i + 1;
    if (r.every((c) => text(c) === "")) continue;
    const name = cell(r, "name");
    const dateText = cell(r, "date");
    // Rows without a date or name are spacing, totals or notes, not bookings.
    if (!dateText && !name) continue;

    const date = parseDate(dateText, year);
    if (!date) {
      skip(n, `couldn't read the date "${dateText}"`);
      continue;
    }
    let times: [Time, Time] | null = null;
    if (cols.start !== undefined && cols.end !== undefined) {
      const a = parseTime(cell(r, "start"));
      const b = parseTime(cell(r, "end"));
      times = a && b ? [a, b] : null;
    } else times = parseRange(cell(r, "time"));
    if (!times) {
      skip(n, "couldn't read the times");
      continue;
    }
    const courtText = cell(r, "court");
    const court = courts.length === 1 && !courtText ? courts[0] : matchCourt(courtText, courts);
    if (!court) {
      skip(n, `court "${courtText}" doesn't match one of your courts`);
      continue;
    }
    if (!name) {
      skip(n, "no name");
      continue;
    }

    const [a, b] = times;
    const startHour = a.hour % 24;
    let endHour = b.minute > 0 ? b.hour + 1 : b.hour;
    if (endHour === 0) endHour = 24;
    if (endHour <= startHour) {
      skip(n, "the end time isn't after the start");
      continue;
    }
    let notes = cell(r, "notes");
    if (a.minute > 0 || b.minute > 0) notes = [notes, `Original time ${cell(r, "start") || cell(r, "time")}${cols.end !== undefined ? ` to ${cell(r, "end")}` : ""}`].filter(Boolean).join(" · ");
    out.push({ date, start_hour: startHour, end_hour: endHour, court, name, notes });
  }
  return out;
}

/** Reads every tab except Reservations and returns the bookings found in the ones laid out as a list. */
export async function convertSheet(sheets: SheetsClient, spreadsheetId: string, courts: string[]): Promise<ConvertResult> {
  const result: ConvertResult = { rows: [], skipped: [], tabsUsed: [], tabsIgnored: [] };
  const seen = new Set<string>();
  for (const tab of (await sheets.tabs(spreadsheetId)).filter((t) => t.title !== TAB_NAME)) {
    const rows = await sheets.read(spreadsheetId, `'${tab.title}'!A1:Z${MAX_SOURCE_ROWS}`, true);
    if (rows.length === 0) continue;
    const found = convertTab(rows, tab.title, courts, result.skipped);
    if (!found) {
      result.tabsIgnored.push(tab.title);
      continue;
    }
    result.tabsUsed.push(tab.title);
    for (const r of found) {
      const k = [r.date, r.start_hour, r.end_hour, r.court].join("|");
      if (seen.has(k)) continue;
      seen.add(k);
      result.rows.push(r);
    }
  }
  if (result.tabsUsed.length === 0) {
    throw new SheetError(
      "We couldn't find a list of bookings in your other tabs. We look for a header row with Date, a Start and End (or Time) and a Name column.",
    );
  }
  result.rows.sort((a, b) => a.date.localeCompare(b.date) || a.start_hour - b.start_hour);
  return result;
}

const serialDate = (d: string) => Math.round((Date.parse(`${d}T00:00:00Z`) - Date.UTC(1899, 11, 30)) / 86_400_000);

/** The row as Date, Start, End, Court, Name, Notes cells. */
export function templateCells(r: ConvertedRow): Cell[] {
  return [serialDate(r.date), r.start_hour / 24, (r.end_hour % 24) / 24, r.court, r.name, r.notes];
}

/** A key for telling a booking already in the Reservations tab from a converted one. */
export const rowKey = (date: string, startHour: number, endHour: number, court: string) =>
  [date, startHour, endHour % 24, court.toLowerCase()].join("|");
