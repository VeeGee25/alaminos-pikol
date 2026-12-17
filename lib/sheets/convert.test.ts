import { describe, expect, it } from "vitest";
import type { SheetsClient } from "./google";
import { convertSheet, templateCells } from "./convert";
import { parseRows, type Cell } from "./parse";

function client(tabs: Record<string, Cell[][]>): SheetsClient {
  return {
    tabs: async () => Object.keys(tabs).map((title, sheetId) => ({ sheetId, title })),
    read: async (_id: string, range: string) => tabs[/^'(.+)'!/.exec(range)![1]],
  } as unknown as SheetsClient;
}
const courts = ["Outdoor Court 1", "Covered Court"];

describe("convertSheet", () => {
  it("reads a list with its own column names and a time range", async () => {
    const r = await convertSheet(
      client({
        May: [
          ["Petsa", "Time", "Court #", "Player", "Remarks"],
          ["May 19, 2026", "5:00 AM - 7:00 AM", "Outdoor 1", "MICCAH", ""],
          ["5/19/2026", "10pm-12am", "Covered", "AB", "paid"],
          ["", "", "", "", ""],
          ["garbage", "x", "Outdoor 1", "Z", ""],
        ],
      }),
      "s",
      courts,
    );
    expect(r.rows).toEqual([
      { date: "2026-05-19", start_hour: 5, end_hour: 7, court: "Outdoor Court 1", name: "MICCAH", notes: "" },
      { date: "2026-05-19", start_hour: 22, end_hour: 24, court: "Covered Court", name: "AB", notes: "paid" },
    ]);
    expect(r.skipped).toHaveLength(1);
  });

  it("reads separate start and end columns and rounds half hours outward", async () => {
    const r = await convertSheet(
      client({ S: [["Date", "Start", "End", "Court", "Name"], ["2026-05-20", "5:30 PM", "6:30 PM", "Covered Court", "KATH"]] }),
      "s",
      courts,
    );
    expect(r.rows[0]).toMatchObject({ start_hour: 17, end_hour: 19 });
    expect(r.rows[0].notes).toContain("Original time");
  });

  it("refuses a tab that isn't a list, and its cells read back through the sheet parser", async () => {
    await expect(convertSheet(client({ Grid: [["", "Court 1", "Court 2"], ["5 AM", "Rita", ""]] }), "s", courts)).rejects.toThrow("couldn't find");
    const cells = templateCells({ date: "2026-05-19", start_hour: 22, end_hour: 24, court: "Covered Court", name: "AB", notes: "" });
    expect(parseRows([["Date", "Start", "End", "Court", "Name", "Notes", "Status"], cells], [{ id: "c", name: "Covered Court" }]).errors).toEqual([]);
  });
});
