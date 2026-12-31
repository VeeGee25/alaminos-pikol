import { describe, expect, it } from "vitest";
import { manilaDateHourToUtc } from "../time";
import { HEADERS, type Cell } from "./parse";
import { normalizeCells, planSync, reservationCells, type DbBooking, type DbReservation, type Linked, type OpResult } from "./reconcile";

const COURTS = [
  { id: "c1", name: "Court 1" },
  { id: "c2", name: "Court 2" },
];
const NOW = new Date("2027-01-01T00:00:00Z");
const at = (date: string, hour: number) => manilaDateHourToUtc(date, hour).toISOString();
const A = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";
const K = "cccccccc-cccc-cccc-cccc-cccccccccccc";

const ext = (id: string, over: Partial<DbReservation> = {}): DbReservation => ({
  id,
  courtId: "c1",
  startsAt: at("2027-01-04", 18),
  endsAt: at("2027-01-04", 20),
  name: "Rita",
  notes: null,
  ...over,
});
const booking = (id: string, over: Partial<DbBooking> = {}): DbBooking => ({
  id,
  courtId: "c1",
  startsAt: at("2027-01-05", 10),
  endsAt: at("2027-01-05", 11),
  name: "Ana",
  status: "accepted",
  ...over,
});
/** The sheet row for a reservation, as synced. */
const sheetRow = (r: DbReservation, rowId: string, status = "Booked", name = COURTS.find((c) => c.id === r.courtId)!.name): Cell[] => [
  ...reservationCells(r, name),
  status,
  rowId,
];
const syncedOf = (r: DbReservation) => normalizeCells(reservationCells(r, "Court 1"));

let counter = 0;
const newId = () => `00000000-0000-0000-0000-${String(++counter).padStart(12, "0")}`;

function plan(values: Cell[][], opts: { linked?: Linked[]; externals?: DbReservation[]; bookings?: DbBooking[]; closures?: { courtId: string; startsAt: string; endsAt: string }[] } = {}) {
  counter = 0;
  return planSync({
    values: [[...HEADERS], ...values],
    courts: COURTS,
    linked: opts.linked ?? [],
    externals: opts.externals ?? [],
    bookings: opts.bookings ?? [],
    closures: opts.closures ?? [],
    now: NOW,
    newId,
  });
}
const linkExt = (rowId: string, e: DbReservation, synced: string[] | null = syncedOf(e)): Linked => ({ rowId, externalId: e.id, bookingId: null, synced });
/** The row ID the first op of this plan is about. */
const firstId = (p: ReturnType<typeof plan>) => (p.ops[0] as { row_id: string }).row_id;
const done = (p: ReturnType<typeof plan>, results: Array<[string, OpResult]> = []) => p.finish(new Map(results));

describe("sheet to app", () => {
  it("creates a reservation from a new row and marks it Booked", () => {
    const e = ext("e1");
    const p = plan([[...reservationCells(e, "Court 1"), "", ""]]);
    expect(p.ops).toMatchObject([{ op: "create", court_id: "c1", name: "Rita" }]);
    const id = firstId(p);
    expect(done(p, [[id, "ok"]])).toEqual([{ range: "'Reservations'!G2:H2", values: [["Booked", id]] }]);
  });

  it("marks a clashing new row Conflict and an unreadable one Error", () => {
    const good = [...reservationCells(ext("e1"), "Court 1"), "", ""];
    const bad: Cell[] = ["nope", "", "", "Court 1", "X", "", "", ""];
    const p = plan([good, bad]);
    const writes = done(p, [[firstId(p), "conflict"]]);
    expect(writes.map((w) => w.values[0][0])).toEqual(["Conflict", expect.stringMatching(/^Error: /)]);
  });

  it("applies an edit made only in the sheet", () => {
    const e = ext("e1");
    const edited = ext("e1", { name: "Rita B" });
    const p = plan([sheetRow(edited, A)], { linked: [linkExt(A, e)], externals: [e] });
    expect(p.ops).toMatchObject([{ op: "update", row_id: A, name: "Rita B" }]);
  });

  it("deletes a reservation whose row was removed", () => {
    const e = ext("e1");
    const p = plan([], { linked: [linkExt(A, e)], externals: [e] });
    expect(p.ops).toEqual([{ op: "delete", row_id: A }]);
  });

  it("keeps everything when many rows vanish at once", () => {
    const list = Array.from({ length: 6 }, (_, i) => ext(`e${i}`, { startsAt: at("2027-01-04", 6 + i), endsAt: at("2027-01-04", 7 + i) }));
    const p = plan([], { linked: list.map((e, i) => linkExt(`0000000${i}-0000-0000-0000-000000000000`, e)), externals: list });
    expect(p.abort).toMatch(/nothing was changed/);
    expect(p.ops).toEqual([]);
  });

  it("ignores edits and deletions to past rows", () => {
    const past = ext("e1", { startsAt: at("2026-12-01", 10), endsAt: at("2026-12-01", 11) });
    const edited = { ...past, name: "Changed" };
    expect(plan([sheetRow(edited, A)], { linked: [linkExt(A, past)], externals: [past] }).ops).toEqual([]);
    expect(plan([], { linked: [linkExt(A, past)], externals: [past] }).ops).toEqual([]);
  });

  it("marks an edit that can't be read Error without touching the database", () => {
    const e = ext("e1");
    const row = sheetRow(e, A);
    row[1] = "soon";
    const p = plan([row], { linked: [linkExt(A, e)], externals: [e] });
    expect(p.ops).toEqual([]);
    expect(done(p)[0].values[0][0]).toMatch(/^Error: /);
  });

  it("treats a repeated ID as a new row, keeping the one that matches its synced copy", () => {
    const e = ext("e1");
    const copy = sheetRow(ext("e1", { name: "Copy" }), A);
    const original = sheetRow(e, A);
    const p = plan([copy, original], { linked: [linkExt(A, e)], externals: [e] });
    expect(p.ops).toMatchObject([{ op: "create", name: "Copy" }]);
  });

  it("marks a reservation covered by a closure Closed and keeps it", () => {
    const e = ext("e1");
    const closure = { courtId: "c1", startsAt: at("2027-01-04", 0), endsAt: at("2027-01-05", 0) };
    const p = plan([sheetRow(e, A)], { linked: [linkExt(A, e)], externals: [e], closures: [closure] });
    expect(p.ops).toEqual([]);
    expect(done(p)).toEqual([{ range: "'Reservations'!G2:H2", values: [["Closed", A]] }]);
  });

  it("does not mistake a sorted sheet for edits", () => {
    const e1 = ext("e1");
    const e2 = ext("e2", { startsAt: at("2027-01-06", 8), endsAt: at("2027-01-06", 9), name: "Bo" });
    const p = plan([sheetRow(e2, B), sheetRow(e1, A)], { linked: [linkExt(A, e1), linkExt(B, e2)], externals: [e1, e2] });
    expect(p.ops).toEqual([]);
    expect(done(p)).toEqual([]);
  });
});

describe("app to sheet", () => {
  it("appends a new booking and links it only if the link was saved", () => {
    const e = ext("e1");
    const b = booking("b1");
    const p = plan([sheetRow(e, A)], { linked: [linkExt(A, e)], externals: [e], bookings: [b] });
    expect(p.ops).toMatchObject([{ op: "link", booking_id: "b1" }]);
    const id = firstId(p);
    expect(done(p, [[id, "ok"]])).toEqual([
      { range: "'Reservations'!A3:H3", values: [[...reservationCells(b, "Court 1"), "Booked", id]] },
    ]);
    expect(done(p, [[id, "invalid"]])).toEqual([]);
  });

  it("shows a cancelled booking as Cancelled but never adds one", () => {
    const b = booking("b1", { status: "cancelled_by_player" });
    const row = sheetRow({ ...ext("x"), ...b, notes: null } as DbReservation, K);
    const linked: Linked = { rowId: K, externalId: null, bookingId: "b1", synced: null };
    expect(done(plan([row], { linked: [linked], bookings: [b] }))).toEqual([{ range: "'Reservations'!G2:H2", values: [["Cancelled", K]] }]);
    expect(plan([], { bookings: [b] }).ops).toEqual([]);
  });

  it("restores an app booking's row that was edited or deleted", () => {
    const b = booking("b1");
    const linked: Linked = { rowId: K, externalId: null, bookingId: "b1", synced: null };
    const cells = reservationCells(b, "Court 1");
    const edited: Cell[] = [...cells.slice(0, 4), "Someone else", "", "Booked", K];
    const p = plan([edited], { linked: [linked], bookings: [b] });
    expect(p.ops).toEqual([]);
    expect(done(p)).toEqual([{ range: "'Reservations'!A2:H2", values: [[...cells, "Booked", K]] }]);

    const gone = plan([], { linked: [linked], bookings: [b] });
    expect(done(gone)).toEqual([{ range: "'Reservations'!A2:H2", values: [[...cells, "Booked", K]] }]);
  });

  it("rewrites a row after its court is renamed, instead of reading it as an edit", () => {
    const e = ext("e1");
    const stale = sheetRow(e, A, "Booked", "Old name");
    const p = plan([stale], { linked: [linkExt(A, e, normalizeCells(stale))], externals: [e] });
    // Only the synced copy is refreshed; the reservation itself isn't touched.
    expect(p.ops).toMatchObject([{ op: "touch", row_id: A }]);
    expect(done(p)).toEqual([{ range: "'Reservations'!A2:H2", values: [[...reservationCells(e, "Court 1"), "Booked", A]] }]);
  });
});

describe("walk-ins", () => {
  const walkIn: DbReservation = {
    id: "11111111-1111-1111-1111-111111111111",
    courtId: "c1",
    startsAt: "2099-01-05T02:00:00.000Z",
    endsAt: "2099-01-05T03:00:00.000Z",
    name: "Ben",
    notes: null,
    walkIn: true,
  };
  const rowId = "22222222-2222-2222-2222-222222222222";
  const header = ["Date"];
  const courts = [{ id: "c1", name: "Court 1" }];
  const row = [...reservationCells(walkIn, "Court 1"), "Walk-in", rowId];
  const link = { rowId, externalId: walkIn.id, bookingId: null, synced: normalizeCells(row) };
  const run = (values: Cell[][], linked: Linked[], externals: DbReservation[]) =>
    planSync({ values, courts, linked, externals, bookings: [], closures: [], now: new Date("2099-01-01T00:00:00Z"), newId: () => rowId });

  it("writes a new one to the sheet and links it", () => {
    const p = run([header], [], [walkIn]);
    expect(p.walkInLinks).toMatchObject([{ row_id: rowId, external_id: walkIn.id }]);
    expect(p.finish(new Map())).toEqual([]);
    expect(p.finish(new Map([[rowId, "ok"]]))[0].values[0].slice(-2)).toEqual(["Walk-in", rowId]);
  });

  it("puts a row deleted from the sheet back instead of deleting the walk-in", () => {
    const p = run([header], [link], [walkIn]);
    expect(p.ops).toEqual([]);
    expect(p.finish(new Map())[0].values[0].slice(-2)).toEqual(["Walk-in", rowId]);
  });

  it("empties the row of a removed walk-in rather than importing it again", () => {
    const p = run([header, row], [], []);
    expect(p.ops).toEqual([]);
    expect(p.finish(new Map())[0].values).toEqual([["", "", "", "", "", "", "", ""]]);
  });
});
