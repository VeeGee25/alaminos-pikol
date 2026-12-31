import Link from "next/link";
import { Icon } from "@/components/layout/Icon";
import { AddWalkIn, SheetDetails, WalkInDetails } from "@/components/owner/WalkIn";
import { GridKeys } from "@/components/owner/GridKeys";
import { ScrollToNow } from "@/components/owner/ScrollToNow";
import { cn } from "@/lib/cn";
import { PAYMENT_STATUS_LABELS } from "@/lib/bookings/status";
import { cellKind, visibleHours, type CalBooking, type CellKind, type GridCell, type GridColumn } from "@/lib/owner/calendar";
import { openSlot } from "@/lib/owner/walk-in-slots";
import { hour12, peso } from "@/lib/schedule";
import { formatManila } from "@/lib/time";
import { withParams } from "@/lib/url";

const KIND_CLASS: Record<CellKind, string> = {
  booking: "bg-booked-soft text-booked hover:ring-2 hover:ring-inset hover:ring-booked/50",
  external: "bg-booked-soft text-booked hover:ring-2 hover:ring-inset hover:ring-booked/50",
  pending: "bg-pending-soft text-pending hover:ring-2 hover:ring-inset hover:ring-pending/50",
  open_play: "bg-openplay-soft text-openplay hover:ring-2 hover:ring-inset hover:ring-openplay/50",
  closed: "bg-closed-soft text-closed",
  available: "bg-surface text-muted",
  unavailable: "bg-closed-soft text-closed",
  outside: "bg-closed-soft text-closed",
  past: "bg-background text-muted",
};

export const OWNER_CALENDAR_LEGEND: Array<{ kind: CellKind; label: string; mark: string }> = [
  { kind: "booking", label: "Booked", mark: "●" },
  { kind: "external", label: "Outside app", mark: "■" },
  { kind: "pending", label: "Request", mark: "!" },
  { kind: "open_play", label: "Open Play", mark: "◆" },
  { kind: "closed", label: "Closed", mark: "✕" },
  { kind: "available", label: "Open", mark: "" },
  { kind: "unavailable", label: "Not bookable", mark: "–" },
  { kind: "outside", label: "Outside hours", mark: "" },
  { kind: "past", label: "Past", mark: "" },
];

/** Written in the first cell of a run, so look-alike tints aren't the only clue. */
const RUN_LABEL: Partial<Record<CellKind, string>> = {
  unavailable: "Not bookable",
  outside: "Outside hours",
  past: "Past",
};

/** The word on a confirmed booking's block. */
function paymentWord(b: CalBooking): { text: string; due: boolean } | null {
  if (b.isExternal || (b.status !== "accepted" && b.status !== "auto_accepted")) return null;
  if (b.paymentStatus === "paid") return { text: "Paid", due: false };
  if (b.paymentStatus === "proof_submitted") return { text: "Check proof", due: true };
  if (b.paymentStatus === "unpaid") return { text: "Unpaid", due: true };
  return null;
}

function describe(c: GridCell, kind: CellKind): string {
  const time = `${hour12(c.hour)} to ${hour12((c.hour + 1) % 24)}`;
  const b = c.booking;
  switch (kind) {
    case "external":
      if (b?.isWalkIn) return `${time}: walk-in, ${b.playerName}. Open walk-in.`;
      return `${time}: reserved outside the app${b?.playerName ? ` by ${b.playerName}` : ""}. Open details.`;
    case "booking":
    case "pending":
    case "open_play":
      return `${time}: ${kind === "pending" ? "booking request" : kind === "open_play" ? "Open Play" : "booked"}${
        b?.playerName ? ` by ${b.playerName}` : ""
      }${b && kind !== "open_play" ? `, ${PAYMENT_STATUS_LABELS[b.paymentStatus].toLowerCase()}` : ""}. Open booking.`;
    case "closed":
      return `${time}: closed${c.closedReason ? ` (${c.closedReason})` : ""}`;
    case "available":
      return `${time}: open${c.rate !== null ? `, ${peso(c.rate)} per hour` : ""}`;
    case "unavailable":
      return `${time}: not bookable`;
    case "past":
      return `${time}: past, not booked`;
    default:
      return `${time}: outside opening hours`;
  }
}

const BAR_CLASS: Partial<Record<CellKind, string>> = {
  booking: "border-booked",
  external: "border-booked",
  pending: "border-pending",
  open_play: "border-accent",
};

const MARK: Partial<Record<CellKind, string>> = { booking: "●", external: "■", pending: "!", open_play: "◆" };

function timeRange(startsAt: string, endsAt: string): string {
  return `${formatManila(new Date(startsAt), "h:mm a")} – ${formatManila(new Date(endsAt), "h:mm a")}`;
}

/** A booking's name, time and payment, written once at the top of its block. */
function BookingText({ b, kind }: { b: CalBooking; kind: CellKind }) {
  const payment = paymentWord(b);
  return (
    <span className="flex min-w-0 items-start gap-2 leading-tight">
      <span aria-hidden="true" className="w-3 shrink-0 pt-0.5 text-center text-xs font-bold">
        {MARK[kind]}
      </span>
      <span className="min-w-0">
        <span className="block truncate text-sm font-bold">
          {kind === "open_play" ? "Open Play" : (b.playerName ?? "Player")}
        </span>
        <span className="block truncate text-xs">{timeRange(b.startsAt, b.endsAt)}</span>
        {payment && (
          <span className={cn("block truncate text-xs", payment.due ? "font-bold text-pending" : "font-semibold")}>
            {payment.text}
          </span>
        )}
      </span>
    </span>
  );
}

/**
 * Hours down, columns across (courts for one day, or days for one court).
 * Booked hours link to the booking; the hour column stays put while the grid
 * scrolls sideways on small screens. A single column scrolls with the page on
 * phones.
 */
export function OwnerCalendarGrid({
  columns,
  nowSlot,
  focusKey,
  focusColumn,
  from,
}: {
  columns: GridColumn[];
  nowSlot?: string;
  /** Changes with the view, date and court, so the grid scrolls into place again. */
  focusKey: string;
  /** Column to bring into view sideways (today or the chosen date). */
  focusColumn?: string;
  /** Where a booking's back link returns to. */
  from: string;
}) {
  const hours = visibleHours(columns);
  const template = `4.5rem repeat(${columns.length}, minmax(7.5rem, 1fr))`;

  return (
    <div
      className={cn(
        "overflow-auto rounded-2xl border border-border bg-surface shadow-sm",
        columns.length === 1 ? "md:max-h-[70vh]" : "max-h-[75dvh]",
      )}
    >
      <ScrollToNow key={focusKey} />
      <GridKeys />
      <div
        role="grid"
        aria-label="Schedule. Arrow keys move between hours."
        className="grid text-sm"
        style={{ gridTemplateColumns: template, minWidth: `calc(4.5rem + ${columns.length} * 7.5rem)` }}
      >
        <div role="row" className="contents">
          <div role="columnheader" className="sticky left-0 top-0 z-20 bg-primary-dark px-3 py-3 font-semibold text-white">
            Time
          </div>
          {columns.map((col) => (
            <div
              key={col.key}
              role="columnheader"
              data-focus={col.key === focusColumn ? "" : undefined}
              className="sticky top-0 z-10 min-w-0 border-l border-white/20 bg-primary-dark px-3 py-3 text-white"
            >
              <span className="block truncate font-semibold">{col.label}</span>
              {col.sublabel && <span className="block truncate text-xs text-white/80">{col.sublabel}</span>}
            </div>
          ))}
        </div>

        {hours.map((hour, row) => {
          const isNow = !!nowSlot && columns.some((col) => col.cells[hour]?.slotStart === nowSlot);
          return (
            <div role="row" key={hour} className="contents">
              <div
                role="rowheader"
                data-now={isNow ? "" : undefined}
                className={cn(
                  "sticky left-0 z-10 flex flex-col justify-center whitespace-nowrap border-b border-border bg-surface px-3 py-1 text-sm font-bold tabular-nums",
                  isNow ? "text-primary" : "text-text",
                )}
              >
                {hour12(hour)}
                {isNow && <span className="block text-xs">Now</span>}
              </div>
              {columns.map((col, column) => {
                const c = col.cells[hour];
                const kind = cellKind(c);
                const b = c.booking;
                const label = `${col.label}${col.sublabel ? `, ${col.sublabel}` : ""}, ${describe(c, kind)}`;
                // A booking over several hours is drawn as one block.
                const next = row + 1 < hours.length ? col.cells[hours[row + 1]].booking : null;
                const start = !!b && (c.isBookingStart || row === 0);
                const end = !!b && next?.id !== b.id;
                const className = cn(
                  "flex min-h-14 min-w-0 items-stretch border-l border-border",
                  b ? cn("bg-surface px-1.5", start && "pt-1.5", end && "border-b pb-1.5") : cn("items-center border-b px-3 py-1", KIND_CLASS[kind]),
                  c.slotStart === nowSlot && "outline outline-2 -outline-offset-2 outline-primary",
                );
                const inner = cn(
                  "flex w-full min-w-0 items-start border-l-4 px-2.5",
                  start && "rounded-t-xl pt-2",
                  end && "rounded-b-xl pb-2",
                  KIND_CLASS[kind],
                  BAR_CLASS[kind],
                );
                // Only a block's first hour is a stop for the keyboard and screen readers.
                const cell = !b || start ? `${row}-${column}` : undefined;
                const hidden = b && !start ? { tabIndex: -1, "aria-hidden": true } : {};
                const body = b && start ? <BookingText b={b} kind={kind} /> : null;

                // A walk-in can be added from this hour on, including the one under way.
                const slot = openSlot(col, c.hour, nowSlot);
                if (slot) {
                  return (
                    <div key={col.key} role="gridcell" className={cn(className, "p-0")}>
                      <AddWalkIn
                        slot={slot}
                        cell={cell}
                        label={`${label}. Add a walk-in.`}
                        className="flex h-full min-h-14 w-full items-center justify-between gap-2 px-3 py-1 text-left hover:bg-primary-light"
                      >
                        <span className="text-xs tabular-nums">{c.rate !== null ? peso(c.rate) : ""}</span>
                        <Icon name="plus" className="h-4 w-4 text-primary" />
                      </AddWalkIn>
                    </div>
                  );
                }
                if (b?.isExternal) {
                  const Details = b.isWalkIn ? WalkInDetails : SheetDetails;
                  return (
                    <div key={col.key} role="gridcell" className={className}>
                      <Details
                        id={b.id}
                        name={b.playerName ?? (b.isWalkIn ? "Walk-in" : "Reserved")}
                        note={b.note}
                        when={`${col.label}, ${timeRange(b.startsAt, b.endsAt)}`}
                        label={label}
                        cell={cell}
                        secondary={!start}
                        className={cn(inner, "text-left")}
                      >
                        {body}
                      </Details>
                    </div>
                  );
                }
                if (b) {
                  return (
                    <div key={col.key} role="gridcell" className={className}>
                      <Link
                        href={withParams(`/owner/bookings/${b.id}`, { from })}
                        aria-label={label}
                        data-cell={cell}
                        {...hidden}
                        className={inner}
                      >
                        {body}
                      </Link>
                    </div>
                  );
                }
                const firstOfRun = row === 0 || cellKind(col.cells[hours[row - 1]]) !== kind;
                return (
                  <div key={col.key} role="gridcell" aria-label={label} tabIndex={-1} data-cell={cell} className={className}>
                    {kind === "closed" ? (
                      <span className="block truncate text-xs">✕ {c.closedReason ?? "Closed"}</span>
                    ) : firstOfRun && RUN_LABEL[kind] ? (
                      <span className="block truncate text-xs font-semibold">{RUN_LABEL[kind]}</span>
                    ) : null}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function OwnerCalendarLegend() {
  return (
    <details>
      <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold text-primary">What the colours mean</summary>
      <ul className="flex flex-wrap gap-2 pt-1 text-sm text-text">
        {OWNER_CALENDAR_LEGEND.map((l) => (
          <li key={l.kind} className="flex items-center gap-2 rounded-full border border-border bg-surface py-1 pl-1 pr-3 shadow-sm">
            <span
              aria-hidden="true"
              className={cn(
                "inline-flex h-6 w-7 items-center justify-center rounded-full border border-border text-xs font-bold",
                KIND_CLASS[l.kind],
              )}
            >
              {l.mark}
            </span>
            {l.label}
          </li>
        ))}
      </ul>
    </details>
  );
}
