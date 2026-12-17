/**
 * Proving the owner controls a sheet, and preparing its Reservations tab. Takes
 * the Google client as an argument so it can be tested without Google.
 */
import type { SheetsClient } from "./google";
import { headerMatches, HEADERS, MAX_ROWS, TAB_NAME, text, type Cell } from "./parse";

/** A problem the owner can fix, shown to them as is. */
export class SheetError extends Error {}

export const tabRange = (a1: string) => `'${TAB_NAME}'!${a1}`;

/** The tab's cells, header first. */
export async function readReservations(client: SheetsClient, spreadsheetId: string): Promise<Cell[][]> {
  const tabs = await client.tabs(spreadsheetId);
  if (!tabs.some((t) => t.title === TAB_NAME)) {
    throw new SheetError(`The sheet has no "${TAB_NAME}" tab. Disconnect and connect it again.`);
  }
  // One row past the limit, to tell "full" from "too many".
  const values = await client.read(spreadsheetId, tabRange(`A1:H${MAX_ROWS + 2}`));
  // Rows holding only empty strings (a formula returning "", a stray space) aren't data.
  while (values.length > 1 && values[values.length - 1].every((c) => text(c) === "")) values.pop();
  if (values.length > MAX_ROWS + 1) throw new SheetError(`Keep the tab under ${MAX_ROWS} rows.`);
  if (!headerMatches(values[0] ?? [])) {
    throw new SheetError(`Row 1 of the "${TAB_NAME}" tab must read: ${HEADERS.slice(0, -1).join(", ")}.`);
  }
  return values;
}

/**
 * Ownership is proven by a tab named with the code, which only an editor can
 * add. That tab then becomes the Reservations tab, or is removed if the owner
 * already made one.
 */
export async function verifyAndPrepare(client: SheetsClient, spreadsheetId: string, code: string, courtNames: string[]) {
  const tabs = await client.tabs(spreadsheetId);
  const proof = tabs.find((t) => t.title.trim().toUpperCase() === code);
  if (!proof) throw new SheetError(`We couldn't find a tab named ${code}. Add it to your sheet, then try again.`);

  const existing = tabs.find((t) => t.title === TAB_NAME);
  let sheetId = proof.sheetId;
  if (existing) {
    const header = (await client.read(spreadsheetId, tabRange("A1:H1")))[0] ?? [];
    if (header.some((c) => String(c ?? "").trim() !== "") && !headerMatches(header)) {
      throw new SheetError(`Your sheet already has a "${TAB_NAME}" tab with other columns. Rename it, then try again.`);
    }
    sheetId = existing.sheetId;
    // Never delete a tab that holds anything.
    const proofIsEmpty = (await client.read(spreadsheetId, `'${proof.title}'`)).length === 0;
    if (proofIsEmpty) await client.batchUpdate(spreadsheetId, [{ deleteSheet: { sheetId: proof.sheetId } }]);
  } else {
    await client.batchUpdate(spreadsheetId, [
      { updateSheetProperties: { properties: { sheetId, title: TAB_NAME }, fields: "title" } },
    ]);
  }

  await client.write(spreadsheetId, [{ range: tabRange("A1:H1"), values: [[...HEADERS]] }]);
  await client.batchUpdate(spreadsheetId, formatRequests(sheetId, courtNames));
}

/**
 * Adds the Reservations tab (header, formats, court drop-down) to a sheet the
 * service account can edit. An existing tab is kept as is if its header matches.
 */
export async function createReservationsTab(client: SheetsClient, spreadsheetId: string, courtNames: string[]) {
  const tabs = await client.tabs(spreadsheetId);
  const existing = tabs.find((t) => t.title === TAB_NAME);
  let sheetId: number;
  let copied: Cell[][] = [];
  if (!existing) {
    // The owner's own schedule: another tab already laid out like ours. It is copied, never changed.
    for (const tab of tabs) {
      const rows = await client.read(spreadsheetId, `'${tab.title}'!A1:F${MAX_ROWS + 2}`);
      if (rows.length > 0 && headerMatches([...(rows[0] ?? []).slice(0, 6), "Status", ""])) {
        copied = rows.slice(1).filter((r) => r.some((c) => text(c) !== "")).map((r) => r.slice(0, 6));
        break;
      }
    }
  }
  if (existing) {
    const header = (await client.read(spreadsheetId, tabRange("A1:H1")))[0] ?? [];
    if (header.some((c) => String(c ?? "").trim() !== "") && !headerMatches(header)) {
      throw new SheetError(`Your sheet already has a "${TAB_NAME}" tab with other columns. Rename it, then try again.`);
    }
    sheetId = existing.sheetId;
  } else {
    const result = await client.addSheet(spreadsheetId, TAB_NAME);
    sheetId = result.sheetId;
  }
  await client.write(spreadsheetId, [{ range: tabRange("A1:H1"), values: [[...HEADERS]] }]);
  await client.batchUpdate(spreadsheetId, formatRequests(sheetId, courtNames));
  // Written after the formats, so dates and times show properly. The sync imports these rows.
  if (copied.length > 0) {
    if (copied.length > MAX_ROWS) throw new SheetError(`Keep the schedule under ${MAX_ROWS} rows.`);
    await client.write(spreadsheetId, [{ range: tabRange(`A2:F${copied.length + 1}`), values: copied }]);
  }
}

function formatRequests(sheetId: number, courtNames: string[]): object[] {
  const column = (index: number) => ({ sheetId, startRowIndex: 1, startColumnIndex: index, endColumnIndex: index + 1 });
  const format = (index: number, type: "DATE" | "TIME", pattern: string) => ({
    repeatCell: {
      range: column(index),
      cell: { userEnteredFormat: { numberFormat: { type, pattern } } },
      fields: "userEnteredFormat.numberFormat",
    },
  });
  return [
    { updateSheetProperties: { properties: { sheetId, gridProperties: { frozenRowCount: 1 } }, fields: "gridProperties.frozenRowCount" } },
    format(0, "DATE", "yyyy-mm-dd"),
    format(1, "TIME", "h:mm am/pm"),
    format(2, "TIME", "h:mm am/pm"),
    {
      setDataValidation: {
        range: column(3),
        rule: {
          condition: { type: "ONE_OF_LIST", values: courtNames.map((name) => ({ userEnteredValue: name })) },
          showCustomUi: true,
        },
      },
    },
    {
      updateDimensionProperties: {
        range: { sheetId, dimension: "COLUMNS", startIndex: HEADERS.indexOf("ID"), endIndex: HEADERS.indexOf("ID") + 1 },
        properties: { hiddenByUser: true },
        fields: "hiddenByUser",
      },
    },
  ];
}
