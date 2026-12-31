"use client";

import { useState } from "react";
import { LinkButton } from "@/components/ui/Button";
import { Icon } from "@/components/layout/Icon";
import { hoursLabel } from "@/lib/bookings/status";
import { cn } from "@/lib/cn";
import { isSelected, selectCell, selectionTotal, type Selection, type WeekCell } from "@/lib/bookings/week";
import { hour12, peso } from "@/lib/schedule";
import { formatManila } from "@/lib/time";

/**
 * Every free hour of one court on one day. Tap an hour to pick it, tap more
 * touching hours to extend, then book the selection.
 */
export function CourtSlotPicker({
  cells,
  href,
  courtName,
  venueName,
  initial,
}: {
  /** All 24 hours of the day, in order, then any hours searched past midnight. */
  cells: WeekCell[];
  /** The court page; the chosen start and hours are appended. */
  href: string;
  courtName: string;
  venueName: string;
  initial: Selection | null;
}) {
  const [selection, setSelection] = useState<Selection | null>(initial);
  const free = cells.map((c, i) => ({ c, i })).filter(({ c }) => c.state === "available");
  const total = selectionTotal(cells, selection);

  let bookHref = href;
  let range = "";
  let start: string | null = null;
  if (selection) {
    start = cells[selection.start].slotStart;
    const end = new Date(new Date(start).getTime() + selection.count * 3600_000);
    bookHref = `${href}?start=${encodeURIComponent(start)}&hours=${selection.count}`;
    range = `${formatManila(start, "h a")} – ${formatManila(end, "h a")}`;
  }

  return (
    <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_16rem] md:items-start">
      <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6" aria-label={`Free times for ${courtName}`}>
        {free.map(({ c, i }) => {
          const on = isSelected(selection, i);
          return (
            <li key={c.slotStart}>
              <button
                type="button"
                aria-pressed={on}
                onClick={() => setSelection((s) => selectCell(cells, s, i))}
                className={cn(
                  "flex min-h-14 w-full flex-col items-center justify-center rounded-xl px-2 py-1.5 text-sm font-bold ring-1 ring-inset transition-colors",
                  on ? "bg-primary text-on-primary ring-primary" : "bg-surface text-text ring-border hover:bg-primary-light hover:ring-primary/40",
                )}
              >
                <span className="inline-flex items-center gap-1">
                  {on && <Icon name="check" className="h-4 w-4" />}
                  {hour12(c.hour)}
                </span>
                {c.day !== cells[0].day && <span className="text-xs font-medium">next day</span>}
                <span className={cn("text-sm font-medium", on ? "text-on-primary/85" : "text-muted")}>{peso(c.rate ?? 0)}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <div className="rounded-xl bg-primary-light/60 p-4" aria-live="polite">
        {selection ? (
          <div className="space-y-2">
            <p className="font-bold text-primary">Selected slot</p>
            <p className="flex items-center gap-2 text-sm">
              <Icon name="calendar" className="h-4 w-4 shrink-0" />
              {formatManila(start!, "EEE, MMM d")}
            </p>
            <p className="flex items-center gap-2 text-sm">
              <Icon name="clock" className="h-4 w-4 shrink-0" />
              {range} ({hoursLabel(selection.count)})
            </p>
            <p className="flex items-center gap-2 text-2xl font-extrabold">
              <Icon name="tag" className="h-5 w-5 shrink-0" />
              {peso(total)}
            </p>
            <LinkButton href={bookHref} className="w-full" aria-label={`Book ${courtName} at ${venueName}, ${range}`}>
              Book Now
              <Icon name="chevronRight" className="h-4 w-4" />
            </LinkButton>
          </div>
        ) : (
          <p className="text-sm text-muted">Tap a time to pick it. Tap the next hours to book longer.</p>
        )}
      </div>
    </div>
  );
}
