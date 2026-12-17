/**
 * The layout of the `Reservations` tab and how its rows are read. Pure, shared
 * by the server actions and tests.
 */
import { addDaysToDateString, manilaDateHourToUtc } from "../time";

export const TAB_NAME = "Reservations";
export const HEADERS = ["Date", "Start", "End", "Court", "Name", "Notes", "Status", "ID"] as const;
export const MAX_ROWS = 5000;

export type Cell = string | number | boolean | null | undefined;

export interface SheetCourt {
  id: string;
  name: string;
}

export interface ParsedRow {
  /** Row number as the sheet shows it (the header is row 1). */
  rowNumber: number;
  /** From the hidden ID column; null when the row hasn't been imported. */
  rowId: string | null;
  courtId: string;
  courtName: string;
  /** UTC ISO instants. */
  startsAt: string;
  endsAt: string;
  name: string;
  notes: string | null;
}

export interface RowError {
  rowNumber: number;
  error: string;
}

/** The id from a sheet link like https://docs.google.com/spreadsheets/d/<id>/edit. */
export function spreadsheetIdFrom(input: string): string | null {
  const match = /^https:\/\/docs\.google\.com\/spreadsheets\/(?:u\/\d+\/)?d\/([A-Za-z0-9_-]{20,100})(?:[/?#]|$)/.exec(
    input.trim(),
  );
  return match?.[1] ?? null;
}

/** Whether row 1 is the expected header. The ID column may still be missing. */
export function headerMatches(header: Cell[]): boolean {
  return HEADERS.every((h, i) => {
    const got = text(header[i]).toLowerCase();
    return got === h.toLowerCase() || (h === "ID" && got === "");
  });
}

export function text(c: Cell): string {
  return c === null || c === undefined ? "" : String(c).trim();
}

/** Sheets counts days from 1899-12-30. */
function parseDate(c: Cell): string | null {
  if (typeof c === "number") {
    if (!Number.isInteger(c) || c < 36526 || c > 73051) return null; // 2000 to 2099
    return new Date(Date.UTC(1899, 11, 30) + c * 86_400_000).toISOString().slice(0, 10);
  }
  // Typed as text: only the unambiguous form, since 3/4 reads two ways.
  const s = text(c);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const d = new Date(`${s}T12:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s ? null : s;
}

/** A whole hour 0–23 from a time cell (fraction of a day), a number or text. */
function parseHour(c: Cell): number | null {
  if (typeof c === "number") {
    if (c >= 0 && c < 1) {
      const hour = c * 24;
      return Math.abs(hour - Math.round(hour)) < 1e-6 ? Math.round(hour) % 24 : null;
    }
    // A plain number such as 18. 1 is left out: it could mean 1 AM or a full day.
    return Number.isInteger(c) && c >= 2 && c <= 24 ? c % 24 : null;
  }
  const m = /^(\d{1,2})(?::00)?\s*(am|pm|nn|mn)?$/i.exec(text(c));
  if (!m) return null;
  const n = Number(m[1]);
  const suffix = m[2]?.toLowerCase();
  if (!suffix) return n <= 24 ? n % 24 : null;
  if (n < 1 || n > 12) return null;
  if (suffix === "nn") return n === 12 ? 12 : null;
  if (suffix === "mn") return n === 12 ? 0 : null;
  return (n % 12) + (suffix === "pm" ? 12 : 0);
}

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Every filled row below the header. A row with no date, start, end or name is
 * treated as blank.
 */
export function parseRows(values: Cell[][], courts: SheetCourt[]): { rows: ParsedRow[]; errors: RowError[] } {
  const byName = new Map(courts.map((c) => [c.name.trim().toLowerCase(), c]));
  const rows: ParsedRow[] = [];
  const errors: RowError[] = [];
  const seenIds = new Set<string>();

  values.slice(1).forEach((cells, i) => {
    const rowNumber = i + 2;
    const [date, start, end, courtCell, nameCell, notesCell, , idCell] = cells;
    if ([date, start, end, nameCell].every((c) => text(c) === "")) return;
    const fail = (error: string) => errors.push({ rowNumber, error });

    const day = parseDate(date);
    if (!day) return fail("Use a real date, such as 2027-01-31.");
    const from = parseHour(start);
    const to = parseHour(end);
    if (from === null || to === null) return fail("Start and End must be whole hours, such as 6 PM.");
    const hours = (to - from + 24) % 24 || 24;
    if (hours > 12) return fail("A reservation can be at most 12 hours.");
    // A venue with one court may leave Court empty.
    const court = text(courtCell) === "" && courts.length === 1 ? courts[0] : byName.get(text(courtCell).toLowerCase());
    if (!court) return fail(`Court must be one of: ${courts.map((c) => c.name).join(", ")}.`);
    const name = text(nameCell);
    if (!name) return fail("Add a name.");
    if (name.length > 120) return fail("Keep the name under 120 characters.");
    const notes = text(notesCell);
    if (notes.length > 500) return fail("Keep the notes under 500 characters.");

    // A copied row carries the original's ID: treat the copy as new.
    const id = text(idCell).toLowerCase();
    const rowId = UUID.test(id) && !seenIds.has(id) ? id : null;
    if (rowId) seenIds.add(rowId);

    // End at or before Start means the next day.
    const endDay = to > from ? day : addDaysToDateString(day, 1);
    rows.push({
      rowNumber,
      rowId,
      courtId: court.id,
      courtName: court.name,
      startsAt: manilaDateHourToUtc(day, from).toISOString(),
      endsAt: manilaDateHourToUtc(endDay, to).toISOString(),
      name,
      notes: notes || null,
    });
  });

  return { rows, errors };
}

export interface Taken {
  courtId: string;
  startsAt: string;
  endsAt: string;
  name: string | null;
  /** Reserved outside the app, so an identical row is the same reservation. */
  isExternal: boolean;
}

export type PreviewState = "new" | "imported" | "conflict";

/** What importing would do with each row, checking rows against `taken` and each other. */
export function previewRows(rows: ParsedRow[], knownIds: Set<string>, taken: Taken[]): Array<ParsedRow & { state: PreviewState }> {
  const held = taken.map((t) => ({ ...t, from: Date.parse(t.startsAt), to: Date.parse(t.endsAt) }));
  return rows.map((row) => {
    if (row.rowId && knownIds.has(row.rowId)) return { ...row, state: "imported" };
    const from = Date.parse(row.startsAt);
    const to = Date.parse(row.endsAt);
    const overlaps = held.filter((h) => h.courtId === row.courtId && h.from < to && from < h.to);
    if (overlaps.some((h) => h.isExternal && h.from === from && h.to === to && h.name === row.name)) {
      return { ...row, state: "imported" };
    }
    if (overlaps.length > 0) return { ...row, state: "conflict" };
    held.push({ courtId: row.courtId, startsAt: row.startsAt, endsAt: row.endsAt, name: row.name, isExternal: false, from, to });
    return { ...row, state: "new" };
  });
}
