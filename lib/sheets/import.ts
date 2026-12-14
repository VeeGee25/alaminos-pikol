/**
 * Saving a sheet's rows and marking the sheet with the outcome. Takes its
 * collaborators as arguments so it can be tested without Google or a database.
 */
import type { SheetsClient } from "./google";
import { parseRows, type Cell, type SheetCourt } from "./parse";
import { readReservations, tabRange } from "./setup";

export type ImportResult = "imported" | "known" | "conflict" | "invalid";

export interface ImportRow {
  row_id: string;
  court_id: string;
  starts_at: string;
  ends_at: string;
  name: string;
  notes: string | null;
}

export interface ImportSummary {
  imported: number;
  known: number;
  conflicts: number;
  errors: number;
}

const STATUS: Record<ImportResult, string> = {
  imported: "Booked",
  known: "Booked",
  conflict: "Conflict",
  invalid: "Error",
};

/**
 * Reads the sheet again (never trusting what the browser was shown), saves the
 * good rows through `save`, then writes Status and ID back.
 */
export async function importSheet(
  client: SheetsClient,
  spreadsheetId: string,
  courts: SheetCourt[],
  save: (rows: ImportRow[]) => Promise<Array<{ row_id: string; result: ImportResult }>>,
  newId: () => string,
): Promise<ImportSummary> {
  const values = await readReservations(client, spreadsheetId);
  const { rows, errors } = parseRows(values, courts);
  const withIds = rows.map((r) => ({ ...r, id: r.rowId ?? newId() }));
  const results = withIds.length
    ? await save(
        withIds.map((r) => ({
          row_id: r.id,
          court_id: r.courtId,
          starts_at: r.startsAt,
          ends_at: r.endsAt,
          name: r.name,
          notes: r.notes,
        })),
      )
    : [];
  const byId = new Map(results.map((r) => [r.row_id, r.result]));

  const updates: Array<{ range: string; values: Cell[][] }> = errors.map((e) => ({
    range: tabRange(`G${e.rowNumber}`),
    values: [[`Error: ${e.error}`]],
  }));
  const summary: ImportSummary = { imported: 0, known: 0, conflicts: 0, errors: errors.length };
  for (const row of withIds) {
    const result = byId.get(row.id) ?? "invalid";
    if (result === "imported") summary.imported++;
    else if (result === "known") summary.known++;
    else if (result === "conflict") summary.conflicts++;
    else summary.errors++;
    const saved = result === "imported" || result === "known";
    updates.push({ range: tabRange(`G${row.rowNumber}:H${row.rowNumber}`), values: [[STATUS[result], saved ? row.id : ""]] });
  }
  if (updates.length) await client.write(spreadsheetId, updates);
  return summary;
}
