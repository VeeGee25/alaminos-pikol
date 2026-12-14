import Link from "next/link";
import { cn } from "@/lib/cn";
import { cellKind, summarizeDay, type CellKind, type GridCell } from "@/lib/owner/calendar";
import { hour12 } from "@/lib/schedule";
import { formatManila, manilaDateHourToUtc, weekdayOfDateString } from "@/lib/time";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const MAX_ENTRIES = 3;

const ENTRY_CLASS: Partial<Record<CellKind, string>> = {
  booking: "bg-booked-soft text-booked",
  external: "bg-booked-soft text-booked",
  pending: "bg-pending-soft font-semibold text-pending",
  open_play: "bg-openplay-soft text-openplay",
};

function entryMark(kind: CellKind): string {
  return kind === "pending" ? "! " : kind === "open_play" ? "◆ " : kind === "external" ? "■ " : "";
}

function entryName(c: GridCell, kind: CellKind): string {
  return kind === "open_play" ? "Open Play" : (c.booking?.playerName ?? "Player");
}

/**
 * One court's month, Monday first. Each day links to its day view, where the
 * bookings can be opened. Small screens show only the number of bookings.
 */
export function OwnerMonthGrid({
  days,
  today,
  dayHref,
}: {
  /** Every date of the month, in order, with that day's 24 cells. */
  days: Array<{ date: string; cells: GridCell[] }>;
  today: string;
  dayHref: (date: string) => string;
}) {
  const leading = days.length > 0 ? (weekdayOfDateString(days[0].date) + 6) % 7 : 0;

  return (
    <div className="overflow-hidden rounded-card border border-border bg-surface">
      <div aria-hidden="true" className="grid grid-cols-7 border-b border-border text-xs text-muted">
        {WEEKDAYS.map((d) => (
          <div key={d} className="px-1 py-2 text-center font-semibold">
            {d}
          </div>
        ))}
      </div>
      <ol className="grid grid-cols-7 gap-px bg-border">
        {Array.from({ length: leading }, (_, i) => (
          <li key={`blank-${i}`} aria-hidden="true" className="bg-background" />
        ))}
        {days.map(({ date, cells }) => {
          const { entries, bookedHours, closed } = summarizeDay(cells);
          const pending = entries.filter((c) => c.booking?.status === "pending").length;
          const count = `${entries.length} ${entries.length === 1 ? "booking" : "bookings"}`;
          const label = [
            formatManila(manilaDateHourToUtc(date, 12), "EEEE, MMM d"),
            date === today ? "today" : "",
            closed ? "closed" : count,
            bookedHours > 0 ? `${bookedHours} ${bookedHours === 1 ? "hour" : "hours"} booked` : "",
            pending > 0 ? `${pending} waiting for you` : "",
            ...entries.map((c) => `${hour12(c.hour)} ${entryName(c, cellKind(c))}`),
          ]
            .filter(Boolean)
            .join(", ");
          return (
            <li key={date} className="min-w-0 bg-surface">
              <Link
                href={dayHref(date)}
                aria-label={`${label}. Open day.`}
                className={cn(
                  "flex h-full min-h-20 flex-col gap-1 p-1 hover:bg-background sm:min-h-28",
                  closed && "bg-closed-soft/50",
                  date === today && "outline outline-2 -outline-offset-2 outline-primary",
                )}
              >
                <span className={cn("text-xs tabular-nums", date === today ? "font-bold text-primary" : "text-muted")}>
                  {Number(date.slice(8))}
                </span>
                {closed && <span className="truncate text-[11px] text-closed">✕ Closed</span>}
                {entries.length > 0 && (
                  <>
                    <span
                      className={cn(
                        "rounded px-1 text-center text-xs font-semibold sm:hidden",
                        ENTRY_CLASS[pending > 0 ? "pending" : "booking"],
                      )}
                    >
                      {pending > 0 && "! "}
                      {entries.length}
                    </span>
                    <span className="hidden min-w-0 flex-col gap-0.5 sm:flex">
                      {entries.slice(0, MAX_ENTRIES).map((c) => {
                        const kind = cellKind(c);
                        return (
                          <span key={c.hour} className={cn("truncate rounded px-1 text-[11px]", ENTRY_CLASS[kind])}>
                            {entryMark(kind)}
                            {hour12(c.hour)} {entryName(c, kind)}
                          </span>
                        );
                      })}
                      {entries.length > MAX_ENTRIES && (
                        <span className="px-1 text-[11px] text-muted">+{entries.length - MAX_ENTRIES} more</span>
                      )}
                    </span>
                  </>
                )}
              </Link>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
