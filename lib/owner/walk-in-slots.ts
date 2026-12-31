/** The hours an owner can still give to a walk-in. */
import { hour12 } from "../schedule";
import { cellKind, type GridColumn } from "./calendar";

export interface WalkInSlot {
  courtId: string;
  startsAt: string;
  when: string;
  /** Hourly rate of each open hour in a row from the start, at most 12. */
  rates: Array<number | null>;
}

/** The slot starting at this hour, or null when nothing can be added there. */
export function openSlot(col: GridColumn, hour: number, nowSlot?: string): WalkInSlot | null {
  const c = col.cells[hour];
  const kind = cellKind(c);
  // The hour under way can still be reserved.
  if (c.booking || !(kind === "available" || (kind === "past" && c.slotStart === nowSlot))) return null;
  const rates = [c.rate];
  for (let h = hour + 1; rates.length < 12 && h < 24; h++) {
    const next = col.cells[h];
    if (next.booking || next.state !== "available") break;
    rates.push(next.rate);
  }
  return {
    courtId: col.courtId,
    startsAt: c.slotStart,
    when: `${col.label}${col.sublabel ? `, ${col.sublabel}` : ""}, ${hour12(c.hour)}`,
    rates,
  };
}
