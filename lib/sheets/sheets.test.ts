import { describe, expect, it } from "vitest";
import { manilaDateHourToUtc } from "../time";
import type { SheetsClient } from "./google";
import { importSheet, type ImportRow } from "./import";
import { HEADERS, parseRows, previewRows, spreadsheetIdFrom, type Cell } from "./parse";
import { createReservationsTab, verifyAndPrepare } from "./setup";

const COURTS = [
  { id: "c1", name: "Court 1" },
  { id: "c2", name: "Court 2" },
];
/** 2027-01-04 as Sheets counts it. */
const DAY = 46391;
const ID = "11111111-1111-1111-1111-111111111111";
const at = (date: string, hour: number) => manilaDateHourToUtc(date, hour).toISOString();
const row = (date: Cell, start: Cell, end: Cell, court: Cell = "Court 1", name: Cell = "Rita", id: Cell = ""): Cell[] => [
  date, start, end, court, name, "", "", id,
];
const parse = (...rows: Cell[][]) => parseRows([[...HEADERS], ...rows], COURTS);

describe("spreadsheetIdFrom", () => {
  const id = "1AbCdEfGhIjKlMnOpQrStUvWxYz_0123456789";

  it("takes the id from a sheet link", () => {
    expect(spreadsheetIdFrom(`https://docs.google.com/spreadsheets/d/${id}/edit?gid=0#gid=0`)).toBe(id);
    expect(spreadsheetIdFrom(` https://docs.google.com/spreadsheets/u/1/d/${id} `)).toBe(id);
  });

  it("rejects other links", () => {
    expect(spreadsheetIdFrom(`https://example.com/spreadsheets/d/${id}`)).toBeNull();
    expect(spreadsheetIdFrom(id)).toBeNull();
  });
});

describe("parseRows", () => {
  it("reads date and time cells as Manila time", () => {
    const { rows, errors } = parse(row(DAY, 18 / 24, 20 / 24));
    expect(errors).toEqual([]);
    expect(rows[0]).toMatchObject({ rowNumber: 2, courtId: "c1", startsAt: at("2027-01-04", 18), endsAt: at("2027-01-04", 20) });
  });

  it("reads times typed as text or plain numbers", () => {
    const { rows } = parse(row("2027-01-04", "6 PM", "8pm"), row("2027-01-04", 8, "12 NN", "court 2"));
    expect(rows.map((r) => [r.startsAt, r.endsAt])).toEqual([
      [at("2027-01-04", 18), at("2027-01-04", 20)],
      [at("2027-01-04", 8), at("2027-01-04", 12)],
    ]);
  });

  it("treats an end at or before the start as the next day", () => {
    const { rows } = parse(row(DAY, "11 PM", "1 AM"));
    expect(rows[0].endsAt).toBe(at("2027-01-05", 1));
  });

  it("explains rows it cannot read", () => {
    const { rows, errors } = parse(
      row("1/4/2027", 8 / 24, 9 / 24),
      row(DAY, 8.5 / 24, 10 / 24),
      row(DAY, 8, 22),
      row(DAY, 8, 9, "Court 9"),
      row(DAY, 8, 9, "Court 1", ""),
    );
    expect(rows).toEqual([]);
    expect(errors.map((e) => e.rowNumber)).toEqual([2, 3, 4, 5, 6]);
  });

  it("skips blank rows, even with a court chosen", () => {
    expect(parse(["", "", "", "Court 1"], [])).toEqual({ rows: [], errors: [] });
  });

  it("treats a copied ID as a new row", () => {
    const { rows } = parse(row(DAY, 8, 9, "Court 1", "Rita", ID), row(DAY, 9, 10, "Court 1", "Rita", ID));
    expect(rows.map((r) => r.rowId)).toEqual([ID, null]);
  });
});

describe("previewRows", () => {
  it("flags clashes with the app and between rows, and recognises what is already in", () => {
    const { rows } = parse(row(DAY, 8, 10), row(DAY, 9, 11), row(DAY, 12, 13), row(DAY, 14, 15), row(DAY, 16, 17, "Court 1", "Rita", ID));
    const taken = [
      { courtId: "c1", startsAt: at("2027-01-04", 12), endsAt: at("2027-01-04", 13), name: "App Player", isExternal: false },
      { courtId: "c1", startsAt: at("2027-01-04", 14), endsAt: at("2027-01-04", 15), name: "Rita", isExternal: true },
    ];
    expect(previewRows(rows, new Set([ID]), taken).map((r) => r.state)).toEqual(["new", "conflict", "conflict", "imported", "imported"]);
  });
});

/** An in-memory sheet: tab title -> cells. */
function fakeSheet(tabs: Record<string, Cell[][]>) {
  const writes: Array<{ range: string; values: Cell[][] }> = [];
  const requests: object[] = [];
  const titles = () => Object.keys(tabs);
  const client: SheetsClient = {
    tabs: async () => titles().map((title, sheetId) => ({ sheetId, title })),
    read: async (_id, range) => {
      const [, title, cells] = /^'(.+)'(?:!(.+))?$/.exec(range)!;
      return cells === "A1:H1" ? tabs[title].slice(0, 1) : tabs[title];
    },
    write: async (_id, data) => void writes.push(...data),
    batchUpdate: async (_id, reqs) => void requests.push(...reqs),
    watch: async () => ({ resourceId: "r", expiresAt: 0 }),
    stopWatch: async () => undefined,
    addSheet: async (_id, title) => {
      tabs[title] = [];
      return { sheetId: titles().length - 1 };
    },
  };
  return { client, writes, requests };
}

describe("verifyAndPrepare", () => {
  const kinds = (requests: object[]) => requests.flatMap((r) => Object.keys(r));

  it("refuses a sheet without the code tab and changes nothing", async () => {
    const sheet = fakeSheet({ Sheet1: [] });
    await expect(verifyAndPrepare(sheet.client, "s", "PIKOL-ABC123", ["Court 1"])).rejects.toThrow("PIKOL-ABC123");
    expect([sheet.writes, sheet.requests]).toEqual([[], []]);
  });

  it("turns the code tab into Reservations", async () => {
    const sheet = fakeSheet({ "pikol-abc123": [] });
    await verifyAndPrepare(sheet.client, "s", "PIKOL-ABC123", ["Court 1"]);
    expect(sheet.requests[0]).toMatchObject({ updateSheetProperties: { properties: { title: "Reservations" } } });
    expect(sheet.writes[0].values).toEqual([[...HEADERS]]);
  });

  it("keeps an existing Reservations tab and removes only an empty code tab", async () => {
    const empty = fakeSheet({ Reservations: [[...HEADERS]], "PIKOL-ABC123": [] });
    await verifyAndPrepare(empty.client, "s", "PIKOL-ABC123", ["Court 1"]);
    expect(kinds(empty.requests)).toContain("deleteSheet");

    const used = fakeSheet({ Reservations: [], "PIKOL-ABC123": [["keep me"]] });
    await verifyAndPrepare(used.client, "s", "PIKOL-ABC123", ["Court 1"]);
    expect(kinds(used.requests)).not.toContain("deleteSheet");
  });

  it("will not overwrite a Reservations tab with other columns", async () => {
    const sheet = fakeSheet({ Reservations: [["Who", "When"]], "PIKOL-ABC123": [] });
    await expect(verifyAndPrepare(sheet.client, "s", "PIKOL-ABC123", ["Court 1"])).rejects.toThrow("Rename it");
    expect(sheet.writes).toEqual([]);
  });
});

describe("importSheet", () => {
  it("saves readable rows and writes each outcome back to its row", async () => {
    const sheet = fakeSheet({ Reservations: [[...HEADERS], row(DAY, 8, 9), row("soon", 8, 9), row(DAY, 10, 11)] });
    let saved: ImportRow[] = [];
    let n = 0;
    const summary = await importSheet(
      sheet.client,
      "s",
      COURTS,
      async (rows) => {
        saved = rows;
        return [
          { row_id: rows[0].row_id, result: "imported" },
          { row_id: rows[1].row_id, result: "conflict" },
        ];
      },
      () => `new-${++n}`,
    );
    expect(saved.map((r) => r.row_id)).toEqual(["new-1", "new-2"]);
    expect(summary).toEqual({ imported: 1, known: 0, conflicts: 1, errors: 1 });
    expect(sheet.writes.map((w) => [w.range, w.values[0][0], w.values[0][1]])).toEqual([
      ["'Reservations'!G3", "Error: Use a real date, such as 2027-01-31.", undefined],
      ["'Reservations'!G2:H2", "Booked", "new-1"],
      ["'Reservations'!G4:H4", "Conflict", ""],
    ]);
  });
});

describe("createReservationsTab", () => {
  it("adds the tab with the header when the sheet has none", async () => {
    const sheet = fakeSheet({ Sheet1: [] });
    await createReservationsTab(sheet.client, "s", ["Court 1"]);
    expect(sheet.writes[0].values[0][0]).toBe("Date");
    expect(sheet.requests.length).toBeGreaterThan(0);
  });

  it("refuses an existing Reservations tab with other columns", async () => {
    const sheet = fakeSheet({ Reservations: [["Foo", "Bar"]] });
    await expect(createReservationsTab(sheet.client, "s", ["Court 1"])).rejects.toThrow("other columns");
  });
});

describe("createReservationsTab with an existing schedule", () => {
  it("copies the rows of a tab laid out like ours and leaves that tab alone", async () => {
    const source: Cell[][] = [
      ["Date", "Start", "End", "Court", "Name", "Notes", "Status"],
      [46000, 0.25, 0.3, "Court 1", "Rita", "", "Booked"],
      [],
    ];
    const sheet = fakeSheet({ Schedule: source });
    await createReservationsTab(sheet.client, "s", ["Court 1"]);
    const rows = sheet.writes.find((w) => w.range.endsWith("A2:F2"));
    expect(rows?.values).toEqual([[46000, 0.25, 0.3, "Court 1", "Rita", ""]]);
    expect(source).toHaveLength(3);
  });
});
