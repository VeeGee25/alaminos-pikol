/**
 * Working out what a sync has to do, from the sheet's rows, the database and
 * the copy of each row as last synced. Pure: no Google, no database.
 *
 * The database is the master record. Per row, the last synced copy shows who
 * changed it: if only the sheet did, the sheet's edit is applied; if the
 * database did (or both), the sheet row is rewritten to match the database.
 */
import { manilaDateString, manilaHour } from "../time";
import { MAX_ROWS, parseRows, text, UUID, type Cell, type ParsedRow, type SheetCourt } from "./parse";

export interface DbReservation {
  id: string;
  courtId: string;
  startsAt: string;
  endsAt: string;
  name: string;
  notes: string | null;
  /** Added on the owner's calendar: the app is its master, like a booking. */
  walkIn?: boolean;
}

export type BookingStatus =
  | "pending"
  | "accepted"
  | "auto_accepted"
  | "rejected"
  | "cancelled_by_player"
  | "cancelled_by_owner";

export interface DbBooking {
  id: string;
  courtId: string;
  startsAt: string;
  endsAt: string;
  /** The player's name, nothing else about them. */
  name: string;
  status: BookingStatus;
}

export interface Closure {
  courtId: string;
  startsAt: string;
  endsAt: string;
}

/** A sheet_rows entry. `synced` is the normalized A–F cells as last synced, if known. */
export interface Linked {
  rowId: string;
  externalId: string | null;
  bookingId: string | null;
  synced: string[] | null;
}

export interface SyncInput {
  /** The tab's cells, header first. */
  values: Cell[][];
  courts: SheetCourt[];
  linked: Linked[];
  externals: DbReservation[];
  bookings: DbBooking[];
  closures: Closure[];
  now: Date;
  newId: () => string;
}

export interface Synced {
  cells: string[];
}

export type Op =
  | {
      op: "create" | "update";
      row_id: string;
      synced: Synced;
      court_id: string;
      starts_at: string;
      ends_at: string;
      name: string;
      notes: string | null;
    }
  | { op: "delete"; row_id: string }
  | { op: "link"; row_id: string; booking_id: string; synced: Synced }
  | { op: "touch"; row_id: string; synced: Synced };

export type OpResult = "ok" | "conflict" | "invalid";

export interface SheetWrite {
  range: string;
  values: Cell[][];
}

export interface SyncPlan {
  /** Set when nothing should be done: the owner has to look first. */
  abort?: string;
  /** Said to the owner after a sync that did its work, such as a full tab. */
  warning?: string;
  ops: Op[];
  /** Walk-ins getting their first sheet row; the caller saves the link before writing. */
  walkInLinks?: Array<{ row_id: string; external_id: string; synced: Synced }>;
  /** The sheet writes, given how each op went. */
  finish(results: Map<string, OpResult>): SheetWrite[];
}

const LIVE: BookingStatus[] = ["pending", "accepted", "auto_accepted"];
/** Fewer rows than this vanishing at once is taken as the owner's deliberate edit. */
const MASS_DELETE_MIN = 5;

const num = (n: number) => String(Math.round(n * 1e9) / 1e9);
/** One cell as comparable text: numbers are rounded so a float round trip doesn't look like an edit. */
const norm = (c: Cell) => (typeof c === "number" ? num(c) : text(c));
export const normalizeCells = (cells: Cell[]): string[] => Array.from({ length: 6 }, (_, i) => norm(cells[i]));
const same = (a: string[], b: string[]) => a.length === b.length && a.every((v, i) => v === b[i]);

/** Days since 1899-12-30, as Sheets counts dates. */
function serialDate(iso: string): number {
  const [y, m, d] = manilaDateString(iso).split("-").map(Number);
  return Date.UTC(y, m - 1, d) / 86_400_000 + 25_569;
}

/** The six cells a reservation is shown as. */
export function reservationCells(r: { startsAt: string; endsAt: string; name: string; notes?: string | null }, courtName: string): Cell[] {
  return [serialDate(r.startsAt), manilaHour(r.startsAt) / 24, manilaHour(r.endsAt) / 24, courtName, r.name, r.notes ?? ""];
}

const WALK_IN = "Walk-in";

const BOOKING_STATUS: Record<BookingStatus, string> = {
  pending: "Pending",
  accepted: "Booked",
  auto_accepted: "Booked",
  rejected: "Rejected",
  cancelled_by_player: "Cancelled",
  cancelled_by_owner: "Cancelled",
};

const overlaps = (a: { startsAt: string; endsAt: string }, b: { startsAt: string; endsAt: string }) =>
  Date.parse(a.startsAt) < Date.parse(b.endsAt) && Date.parse(b.startsAt) < Date.parse(a.endsAt);

interface Entry {
  rowNumber: number;
  cells: Cell[];
  /** The row's identity once duplicates are settled; null when it is a new row. */
  id: string | null;
  parsed?: ParsedRow;
  error?: string;
}

export function planSync(input: SyncInput): SyncPlan {
  const { values, courts, linked, now, newId } = input;
  const courtName = new Map(courts.map((c) => [c.id, c.name]));
  const external = new Map(input.externals.map((e) => [e.id, e]));
  const booking = new Map(input.bookings.map((b) => [b.id, b]));
  const linkedBy = new Map(linked.map((l) => [l.rowId, l]));

  // ---- Read the sheet ------------------------------------------------------
  const { rows, errors } = parseRows(values, courts);
  const parsedAt = new Map(rows.map((r) => [r.rowNumber, r]));
  const errorAt = new Map(errors.map((e) => [e.rowNumber, e.error]));
  const numbers = [...parsedAt.keys(), ...errorAt.keys()].sort((a, b) => a - b);
  const idAt = (n: number) => {
    const raw = text(values[n - 1]?.[7]).toLowerCase();
    return UUID.test(raw) ? raw : null;
  };

  // A repeated ID belongs to one row only: the one still matching its synced
  // cells if there is one, else the first. The others are new rows.
  const owner = new Map<string, number>();
  for (const n of numbers) {
    const id = idAt(n);
    if (!id) continue;
    const had = owner.get(id);
    const synced = linkedBy.get(id)?.synced;
    const matches = (row: number) => synced && same(normalizeCells(values[row - 1] ?? []), synced);
    if (had === undefined || (!matches(had) && matches(n))) owner.set(id, n);
  }

  const entries: Entry[] = numbers.map((n) => {
    const id = idAt(n);
    return {
      rowNumber: n,
      cells: values[n - 1] ?? [],
      id: id && owner.get(id) === n ? id : null,
      parsed: parsedAt.get(n),
      error: errorAt.get(n),
    };
  });

  // ---- Decide --------------------------------------------------------------
  const ops: Op[] = [];
  const creates: Op[] = [];
  const deletes: Op[] = [];
  const post: Array<(r: Map<string, OpResult>) => SheetWrite[]> = [];
  const seen = new Set<string>();
  const range = (a1: string) => `'Reservations'!${a1}`;

  /** Rewrite only what differs: the whole row if A–F changed, else Status and ID. */
  function rowWrite(e: Entry, cells: Cell[] | null, status: string, id?: string): SheetWrite[] {
    const curStatus = text(e.cells[6]);
    const curId = text(e.cells[7]).toLowerCase();
    const wantId = id ?? curId;
    if (cells && !same(normalizeCells(e.cells), normalizeCells(cells))) {
      return [{ range: range(`A${e.rowNumber}:H${e.rowNumber}`), values: [[...cells, status, wantId]] }];
    }
    if (curStatus !== status || curId !== wantId) {
      return [{ range: range(`G${e.rowNumber}:H${e.rowNumber}`), values: [[status, wantId]] }];
    }
    return [];
  }

  const closedStatus = (r: { courtId: string; startsAt: string; endsAt: string }) =>
    input.closures.some((c) => c.courtId === r.courtId && overlaps(c, r)) ? "Closed" : "Booked";

  for (const e of entries) {
    const link = e.id ? linkedBy.get(e.id) : undefined;

    // The row of a walk-in removed in the app: empty it, or it would come back as a sheet reservation.
    const rawId = idAt(e.rowNumber);
    if (rawId && !linkedBy.has(rawId) && text(e.cells[6]) === WALK_IN) {
      post.push(() => [{ range: range(`A${e.rowNumber}:H${e.rowNumber}`), values: [["", "", "", "", "", "", "", ""]] }]);
      continue;
    }

    // New row (or an ID we don't know, such as one copied from another sheet).
    if (!link) {
      if (!e.parsed) {
        post.push(() => rowWrite(e, null, `Error: ${e.error}`));
        continue;
      }
      const p = e.parsed;
      const rowId = e.id ?? newId();
      const op: Op = {
        op: "create",
        row_id: rowId,
        court_id: p.courtId,
        starts_at: p.startsAt,
        ends_at: p.endsAt,
        name: p.name,
        notes: p.notes,
        synced: { cells: normalizeCells(e.cells) },
      };
      creates.push(op);
      post.push((results) => {
        const result = results.get(rowId);
        if (result === "ok") return rowWrite(e, null, closedStatus(p), rowId);
        // A clash leaves the saved reservation alone; the row is tried again at each sync.
        if (result === "conflict") return rowWrite(e, null, "Conflict");
        return rowWrite(e, null, "Error: This row could not be saved.");
      });
      continue;
    }

    seen.add(link.rowId);

    if (link.bookingId) {
      const b = booking.get(link.bookingId);
      if (!b) continue;
      post.push(() => rowWrite(e, reservationCells(b, courtName.get(b.courtId) ?? ""), BOOKING_STATUS[b.status], link.rowId));
      continue;
    }

    const ext = link.externalId ? external.get(link.externalId) : undefined;
    if (!ext) continue;
    // Past rows are history: leave them be.
    if (Date.parse(ext.endsAt) < now.getTime()) continue;
    if (ext.walkIn) {
      post.push(() => rowWrite(e, reservationCells(ext, courtName.get(ext.courtId) ?? ""), WALK_IN, link.rowId));
      continue;
    }

    const dbCells = reservationCells(ext, courtName.get(ext.courtId) ?? "");
    const sheetChanged = !link.synced || !same(normalizeCells(e.cells), link.synced);
    const dbChanged = !!link.synced && !same(normalizeCells(dbCells), link.synced);

    if (sheetChanged && !dbChanged) {
      if (!e.parsed) {
        post.push(() => rowWrite(e, null, `Error: ${e.error}`));
        continue;
      }
      const p = e.parsed;
      const unchanged =
        p.courtId === ext.courtId &&
        Date.parse(p.startsAt) === Date.parse(ext.startsAt) &&
        Date.parse(p.endsAt) === Date.parse(ext.endsAt) &&
        p.name === ext.name &&
        (p.notes ?? "") === (ext.notes ?? "");
      const synced = { cells: normalizeCells(e.cells) };
      if (unchanged) {
        ops.push({ op: "touch", row_id: link.rowId, synced });
        post.push(() => rowWrite(e, null, closedStatus(p)));
      } else {
        ops.push({
          op: "update",
          row_id: link.rowId,
          court_id: p.courtId,
          starts_at: p.startsAt,
          ends_at: p.endsAt,
          name: p.name,
          notes: p.notes,
          synced,
        });
        post.push((results) => rowWrite(e, null, results.get(link.rowId) === "ok" ? closedStatus(p) : results.get(link.rowId) === "conflict" ? "Conflict" : "Error: This row could not be saved."));
      }
      continue;
    }

    // The database changed (or both did): the sheet row follows it.
    if (dbChanged) ops.push({ op: "touch", row_id: link.rowId, synced: { cells: normalizeCells(dbCells) } });
    post.push(() => rowWrite(e, dbCells, closedStatus(ext), link.rowId));
  }

  // ---- Rows that left the sheet -------------------------------------------
  const appended: Array<{ rowId: string; cells: Cell[]; status: string; needsLink: string | null }> = [];
  let externalCount = 0;
  for (const l of linked) {
    if (l.externalId) {
      const ext = external.get(l.externalId);
      if (!ext || Date.parse(ext.endsAt) < now.getTime()) continue;
      if (ext.walkIn) {
        // Deleted from the sheet: put it back, as for an app booking.
        if (!seen.has(l.rowId)) appended.push({ rowId: l.rowId, cells: reservationCells(ext, courtName.get(ext.courtId) ?? ""), status: WALK_IN, needsLink: null });
        continue;
      }
      externalCount++;
      if (!seen.has(l.rowId)) deletes.push({ op: "delete", row_id: l.rowId });
    } else if (l.bookingId && !seen.has(l.rowId)) {
      // An app booking's row was deleted from the sheet: put it back.
      const b = booking.get(l.bookingId);
      if (b) appended.push({ rowId: l.rowId, cells: reservationCells(b, courtName.get(b.courtId) ?? ""), status: BOOKING_STATUS[b.status], needsLink: null });
    }
  }

  if (deletes.length >= MASS_DELETE_MIN && deletes.length * 2 > externalCount) {
    return {
      abort: `${deletes.length} of ${externalCount} reservations vanished from the sheet at once, so nothing was changed. If that was on purpose, delete them in the app; otherwise restore the rows.`,
      ops: [],
      finish: () => [],
    };
  }

  // ---- Bookings that have no row yet --------------------------------------
  const linkedBookings = new Set(linked.map((l) => l.bookingId));
  for (const b of input.bookings) {
    if (linkedBookings.has(b.id) || !LIVE.includes(b.status)) continue;
    const cells = reservationCells(b, courtName.get(b.courtId) ?? "");
    const rowId = newId();
    appended.push({ rowId, cells, status: BOOKING_STATUS[b.status], needsLink: b.id });
    ops.push({ op: "link", row_id: rowId, booking_id: b.id, synced: { cells: normalizeCells(cells) } });
  }

  const walkInLinks: NonNullable<SyncPlan["walkInLinks"]> = [];
  const linkedExternals = new Set(linked.map((l) => l.externalId));
  for (const ext of input.externals) {
    if (!ext.walkIn || linkedExternals.has(ext.id) || Date.parse(ext.endsAt) < now.getTime()) continue;
    const cells = reservationCells(ext, courtName.get(ext.courtId) ?? "");
    const rowId = newId();
    appended.push({ rowId, cells, status: WALK_IN, needsLink: ext.id });
    walkInLinks.push({ row_id: rowId, external_id: ext.id, synced: { cells: normalizeCells(cells) } });
  }

  // Deletes first, so a row re-created after a failed run doesn't clash with its old self.
  const ordered = [...deletes, ...ops, ...creates];

  let warning: string | undefined;
  const room = Math.max(0, MAX_ROWS + 1 - values.length);
  if (appended.length > room) warning = `The sheet is full (${MAX_ROWS} rows), so ${appended.length - room} reservations were not added to it.`;

  return {
    warning,
    ops: ordered,
    walkInLinks,
    finish(results) {
      const writes = post.flatMap((fn) => fn(results));
      let next = values.length + 1;
      for (const a of appended.slice(0, room)) {
        if (a.needsLink && results.get(a.rowId) !== "ok") continue;
        writes.push({ range: range(`A${next}:H${next}`), values: [[...a.cells, a.status, a.rowId]] });
        next++;
      }
      return writes;
    },
  };
}
