import "server-only";

/**
 * Turns an owner's own schedule layout (any tab, any columns) into rows of the
 * Reservations template, using Claude. The model only proposes rows; they are
 * checked against the venue's courts and go through the normal sync, which
 * rejects anything it can't read.
 */
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { serverEnv } from "@/lib/env";
import type { SheetsClient } from "./google";
import { text, TAB_NAME, type Cell } from "./parse";
import { SheetError } from "./setup";

const CHUNK_ROWS = 120;
const HEADER_ROWS = 8;
const MAX_SOURCE_ROWS = 4000;
const CONCURRENCY = 4;

const rowSchema = z.object({
  rows: z.array(
    z.object({
      date: z.string().describe("YYYY-MM-DD"),
      start_hour: z.number().int().describe("0-23"),
      end_hour: z.number().int().describe("1-24; 24 means midnight at the end of the day"),
      court: z.string().describe("Exactly one of the venue's court names"),
      name: z.string(),
      notes: z.string(),
    }),
  ),
});

export type ConvertedRow = z.infer<typeof rowSchema>["rows"][number];

export function aiEnabled(): boolean {
  return !!serverEnv().ANTHROPIC_API_KEY;
}

const colName = (i: number) => String.fromCharCode(65 + i);

/** A tab's cells as tab-separated lines, each starting with its row number. */
function dump(rows: Cell[][], from: number, to: number): string {
  return rows
    .slice(from, to)
    .map((r, i) => `${from + i + 1}\t${r.slice(0, 26).map((c) => text(c).replace(/\s+/g, " ")).join("\t")}`)
    .join("\n");
}

function system(courts: string[], today: string, tab: string) {
  return `You convert a pickleball venue owner's booking schedule, copied from a Google Sheet, into clean booking rows.

The venue's courts are: ${courts.map((c) => `"${c}"`).join(", ")}.
Today is ${today}. The sheet tab is named "${tab}".

Rules:
- Output one row per booking: a person (or group) reserving one court for a period of time. Ignore titles, headers, legends, totals, notes to self, empty cells, cancelled bookings and anything that is not a reservation.
- If one cell covers several hours or several courts, output one row per court, each with its own start and end.
- "date" is YYYY-MM-DD. When the year is missing, take it from the tab name or nearby cells; otherwise use the year that puts the date closest to today.
- Times are whole hours in 24-hour numbers. If a booking doesn't start and end on the hour, round the start down and the end up, and say the original time in "notes". "12 AM" as an end time is 24.
- "court" must be copied exactly from the venue's courts above. Map the sheet's own labels onto them ("Outdoor 1" is "Outdoor Court 1" if that exists). If you can't tell which court, leave out the row.
- "name" is who booked, as written. "notes" holds anything else useful (phone numbers excluded) or an empty string.
- Never invent bookings. Rows you can't read are left out.
The first lines of the tab are repeated in every request so you can see its headers; only convert the rows marked as the part to convert.`;
}

async function convertChunk(client: Anthropic, model: string, courts: string[], tab: string, header: string, part: string) {
  const response = await client.messages.parse({
    model,
    max_tokens: 32000,
    system: system(courts, new Date().toISOString().slice(0, 10), tab),
    messages: [
      {
        role: "user",
        content: `Tab headers (rows 1-${HEADER_ROWS}):\n${header}\n\nPart to convert:\n${part}`,
      },
    ],
    output_config: { format: zodOutputFormat(rowSchema) },
  });
  if (response.stop_reason === "refusal" || !response.parsed_output) return [];
  return response.parsed_output.rows;
}

/** Reads every other tab of the sheet and returns the bookings found, matched to the venue's courts. */
export async function convertSheet(sheets: SheetsClient, spreadsheetId: string, courts: string[]): Promise<ConvertedRow[]> {
  const key = serverEnv().ANTHROPIC_API_KEY;
  if (!key) throw new SheetError("AI conversion isn't set up on this site yet.");
  const model = serverEnv().SHEET_AI_MODEL || "claude-opus-5-5";
  const client = new Anthropic({ apiKey: key });

  const tabs = (await sheets.tabs(spreadsheetId)).filter((t) => t.title !== TAB_NAME);
  const jobs: Array<() => Promise<ConvertedRow[]>> = [];
  for (const tab of tabs) {
    const rows = await sheets.read(spreadsheetId, `'${tab.title}'!A1:Z${MAX_SOURCE_ROWS}`, true);
    while (rows.length && rows[rows.length - 1].every((c) => text(c) === "")) rows.pop();
    if (rows.length === 0) continue;
    const header = dump(rows, 0, HEADER_ROWS);
    for (let from = 0; from < rows.length; from += CHUNK_ROWS) {
      const part = dump(rows, from, from + CHUNK_ROWS);
      if (part.replace(/[\d\s]/g, "") === "") continue;
      jobs.push(() => convertChunk(client, model, courts, tab.title, header, part));
    }
  }
  if (jobs.length === 0) throw new SheetError("There's no other data in the sheet to convert.");

  const found: ConvertedRow[] = [];
  let next = 0;
  async function worker() {
    while (next < jobs.length) {
      const job = jobs[next++];
      found.push(...(await job()));
    }
  }
  try {
    await Promise.all(Array.from({ length: Math.min(CONCURRENCY, jobs.length) }, worker));
  } catch (e) {
    if (e instanceof Anthropic.APIError) {
      console.error("Sheet AI conversion failed", e.status, e.message);
      throw new SheetError("The conversion service failed. Please try again.");
    }
    throw e;
  }

  // Only rows on a real court and a sensible time go on.
  const byName = new Map(courts.map((c) => [c.toLowerCase(), c]));
  const seen = new Set<string>();
  const clean: ConvertedRow[] = [];
  for (const r of found) {
    const court = byName.get(r.court.trim().toLowerCase());
    if (!court || !/^\d{4}-\d{2}-\d{2}$/.test(r.date) || !r.name.trim()) continue;
    if (r.start_hour < 0 || r.start_hour > 23 || r.end_hour <= r.start_hour || r.end_hour > 24) continue;
    const k = [r.date, r.start_hour, r.end_hour, court].join("|");
    if (seen.has(k)) continue;
    seen.add(k);
    clean.push({ ...r, court, name: r.name.trim(), notes: r.notes.trim() });
  }
  return clean.sort((a, b) => a.date.localeCompare(b.date) || a.start_hour - b.start_hour);
}

const serialDate = (iso: string) => Math.round((Date.parse(`${iso}T00:00:00Z`) - Date.UTC(1899, 11, 30)) / 86_400_000);

/** The row as Date, Start, End, Court, Name, Notes cells. */
export function templateCells(r: ConvertedRow): Cell[] {
  return [serialDate(r.date), r.start_hour / 24, (r.end_hour % 24) / 24, r.court, r.name, r.notes];
}

/** A key for telling a booking already in the Reservations tab from a converted one. */
export const rowKey = (date: string, startHour: number, endHour: number, court: string) =>
  [date, startHour, endHour % 24, court.toLowerCase()].join("|");
