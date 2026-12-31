/**
 * Weekly calendar model: the rows from get_court_week, and the rules for
 * selecting consecutive available hours (selections may cross midnight).
 * Pure functions, shared by the calendar component and tests.
 */

export type CellState = "past" | "closed" | "pending" | "open_play" | "booked" | "outside" | "unavailable" | "available";

export interface WeekCell {
  /** UTC instant (ISO) the hour starts. */
  slotStart: string;
  /** Manila date `YYYY-MM-DD`. */
  day: string;
  /** Manila hour 0–23. */
  hour: number;
  state: CellState;
  /** Hourly price when the hour is open and priced. */
  rate: number | null;
  /** The signed-in viewer's own booking. */
  isMine: boolean;
  /** Closure reason label ("Rain") when state is "closed". */
  closedReason: string | null;
  /** The Open Play session on this hour when state is "open_play". */
  openPlayId: string | null;
  /** Spots left in that session. */
  spotsLeft: number | null;
}

export interface WeekRow {
  slot_start: string;
  day: string;
  hour: number;
  state: string;
  rate: number | null;
  is_mine: boolean;
  closed_reason?: string | null;
  open_play_id?: string | null;
  spots_left?: number | null;
}

const STATES = new Set<CellState>(["past", "closed", "pending", "open_play", "booked", "outside", "unavailable", "available"]);

export function toCells(rows: WeekRow[]): WeekCell[] {
  return rows
    .map((r) => {
      const rate = r.rate === null ? null : Number(r.rate);
      let state = (STATES.has(r.state as CellState) ? r.state : "unavailable") as CellState;
      // Without a session id there's nothing to link to: show it as booked.
      if (state === "open_play" && !r.open_play_id) state = "booked";
      // A closure over hours the court isn't open anyway reads as "outside".
      if (state === "closed" && rate === null) state = "outside";
      return {
        slotStart: new Date(r.slot_start).toISOString(),
        day: r.day,
        hour: r.hour,
        state,
        rate,
        isMine: r.is_mine,
        closedReason: state === "closed" ? (r.closed_reason ?? null) : null,
        openPlayId: state === "open_play" ? (r.open_play_id ?? null) : null,
        spotsLeft: state === "open_play" && r.spots_left != null ? Number(r.spots_left) : null,
      };
    })
    .sort((a, b) => a.slotStart.localeCompare(b.slotStart));
}

/** A run of consecutive cells, by index into the chronological cell list. */
export interface Selection {
  start: number;
  count: number;
}

export const MAX_BOOKING_HOURS = 12;

function allAvailable(cells: WeekCell[], from: number, to: number): boolean {
  for (let i = from; i <= to; i++) if (cells[i]?.state !== "available") return false;
  return true;
}

/**
 * Next selection after the user picks the cell at `index`:
 * - nothing selected: select that hour
 * - the only selected hour again: clear
 * - the first or last hour of a longer selection: drop that hour
 * - in the middle of a longer selection: start over from that hour
 * - after / before the selection: extend to it when every hour between is
 *   available and the total stays within the limit; otherwise start over
 */
export function selectCell(
  cells: WeekCell[],
  selection: Selection | null,
  index: number,
  maxHours = MAX_BOOKING_HOURS,
): Selection | null {
  if (cells[index]?.state !== "available") return selection;
  if (!selection) return { start: index, count: 1 };

  const end = selection.start + selection.count - 1;
  if (index >= selection.start && index <= end) {
    if (selection.count === 1) return null;
    if (index === end) return { start: selection.start, count: selection.count - 1 };
    if (index === selection.start) return { start: index + 1, count: selection.count - 1 };
    return { start: index, count: 1 };
  }
  if (index > end) {
    const count = index - selection.start + 1;
    return count <= maxHours && allAvailable(cells, end + 1, index) ? { start: selection.start, count } : { start: index, count: 1 };
  }
  const count = end - index + 1;
  return count <= maxHours && allAvailable(cells, index, selection.start - 1) ? { start: index, count } : { start: index, count: 1 };
}

/** Drop a selection that is no longer fully available (e.g. after a live update). */
export function validSelection(cells: WeekCell[], selection: Selection | null): Selection | null {
  if (!selection) return null;
  return allAvailable(cells, selection.start, selection.start + selection.count - 1) ? selection : null;
}

export function isSelected(selection: Selection | null, index: number): boolean {
  return !!selection && index >= selection.start && index < selection.start + selection.count;
}

/** Sum of the hourly prices in the selection. */
export function selectionTotal(cells: WeekCell[], selection: Selection | null): number {
  if (!selection) return 0;
  let total = 0;
  for (let i = selection.start; i < selection.start + selection.count; i++) total += cells[i]?.rate ?? 0;
  return total;
}

/** Whether the hour is within opening hours (past hours keep their rate when open). */
export function isOpenCell(cell: WeekCell): boolean {
  if (cell.state === "outside") return false;
  if (cell.state === "past" || cell.state === "closed") return cell.rate !== null;
  return true;
}

/**
 * Rows to draw: from the earliest opening hour to the latest closing hour in
 * the week (all 24 for a 24/7 court). Falls back to 6 AM–10 PM when the court
 * has no open hours that week.
 */
export function visibleHours(cells: WeekCell[]): number[] {
  let min = 24;
  let max = -1;
  for (const c of cells) {
    if (!isOpenCell(c)) continue;
    min = Math.min(min, c.hour);
    max = Math.max(max, c.hour);
  }
  if (max < 0) {
    min = 6;
    max = 21;
  }
  return Array.from({ length: max - min + 1 }, (_, i) => min + i);
}
