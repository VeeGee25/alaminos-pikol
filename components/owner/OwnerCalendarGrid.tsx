import Link from "next/link";
import { Icon } from "@/components/layout/Icon";
import { AddWalkIn, WalkInDetails } from "@/components/owner/WalkIn";
import { ScrollToNow } from "@/components/owner/ScrollToNow";
import { cn } from "@/lib/cn";
import { PAYMENT_STATUS_LABELS } from "@/lib/bookings/status";
import { cellKind, visibleHours, type CellKind, type GridCell, type GridColumn } from "@/lib/owner/calendar";
import { hour12, peso } from "@/lib/schedule";
import { formatManila } from "@/lib/time";

const KIND_CLASS: Record<CellKind, string> = {
  booking: "bg-booked-soft text-booked hover:ring-2 hover:ring-inset hover:ring-booked/50",
  external: "bg-booked-soft text-booked",
  pending: "bg-pending-soft text-pending hover:ring-2 hover:ring-inset hover:ring-pending/50",
  open_play: "bg-openplay-soft text-openplay hover:ring-2 hover:ring-inset hover:ring-openplay/50",
  closed: "bg-closed-soft text-closed",
  available: "bg-surface text-muted",
  unavailable: "bg-closed-soft/50 text-muted",
  outside: "bg-closed-soft/50",
  past: "bg-background text-muted/70",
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
];

function describe(c: GridCell, kind: CellKind): string {
  const time = `${hour12(c.hour)} to ${hour12((c.hour + 1) % 24)}`;
  const b = c.booking;
  switch (kind) {
    case "external":
      if (b?.isWalkIn) return `${time}: walk-in, ${b.playerName}. Open walk-in.`;
      return `${time}: reserved outside the app${b?.playerName ? ` by ${b.playerName}` : ""}`;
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

function CellBody({ c, kind }: { c: GridCell; kind: CellKind }) {
  const b = c.booking;
  if (b) {
    if (!c.isBookingStart) return <span aria-hidden="true" className="block h-full pl-2 text-xs opacity-70">↳</span>;
    return (
      <span className="flex min-w-0 items-start gap-2 leading-tight">
        <span aria-hidden="true" className="w-3 shrink-0 pt-0.5 text-center text-xs font-bold">
          {MARK[kind]}
        </span>
        <span className="min-w-0">
          <span className="block truncate text-sm font-bold">
            {kind === "open_play" ? "Open Play" : (b.playerName ?? "Player")}
          </span>
          <span className="block truncate text-xs opacity-80">{timeRange(b.startsAt, b.endsAt)}</span>
        </span>
      </span>
    );
  }
  if (kind === "closed") return <span className="block truncate text-xs">✕ {c.closedReason ?? "Closed"}</span>;
  if (kind === "available" && c.rate !== null) return <span className="text-xs tabular-nums">{peso(c.rate)}</span>;
  if (kind === "unavailable") return <span className="text-xs">–</span>;
  return null;
}

/** Open hours in a row from `hour`, for the walk-in length choices. */
function openRun(col: GridColumn, hour: number): number {
  let n = 1;
  while (n < 12 && hour + n < 24) {
    const next = col.cells[hour + n];
    if (next.booking || next.state !== "available") break;
    n++;
  }
  return n;
}

/**
 * Hours down, columns across (courts for one day, or days for one court).
 * Booked hours link to the booking; the hour column stays put while the grid
 * scrolls sideways on small screens.
 */
export function OwnerCalendarGrid({ columns, nowSlot }: { columns: GridColumn[]; nowSlot?: string }) {
  const hours = visibleHours(columns);
  const template = `4.5rem repeat(${columns.length}, minmax(8.5rem, 1fr))`;

  return (
    <div className="max-h-[70vh] overflow-auto rounded-2xl border border-border bg-surface shadow-sm">
      <ScrollToNow />
      <div role="table" aria-label="Schedule" className="grid min-w-max text-sm" style={{ gridTemplateColumns: template }}>
        <div role="row" className="contents">
          <div role="columnheader" className="sticky left-0 top-0 z-20 bg-primary-dark px-4 py-3 font-semibold text-white">
            Time
          </div>
          {columns.map((col) => (
            <div
              key={col.key}
              role="columnheader"
              className="sticky top-0 z-10 border-l border-white/20 bg-primary-dark px-4 py-3 text-white"
            >
              <span className="block truncate font-semibold">{col.label}</span>
              {col.sublabel && <span className="block truncate text-xs text-white/70">{col.sublabel}</span>}
            </div>
          ))}
        </div>

        {hours.map((hour) => {
          const isNow = !!nowSlot && columns.some((col) => col.cells[hour]?.slotStart === nowSlot);
          return (
            <div role="row" key={hour} className="contents">
              <div
                role="rowheader"
                data-now={isNow ? "" : undefined}
                className={cn(
                  "sticky left-0 z-10 flex flex-col justify-center border-b border-border bg-surface px-4 py-1 text-sm tabular-nums",
                  isNow ? "font-bold text-primary" : "font-bold text-text",
                )}
              >
                {hour12(hour)}
                {isNow && <span className="block text-xs">Now</span>}
              </div>
              {columns.map((col) => {
                const c = col.cells[hour];
                const kind = cellKind(c);
                const label = `${col.label}${col.sublabel ? `, ${col.sublabel}` : ""}, ${describe(c, kind)}`;
                const hasBooking = !!c.booking;
                const className = cn(
                  "flex min-h-14 items-stretch border-b border-l border-border",
                  hasBooking ? "bg-surface p-1.5" : cn("items-center px-3 py-1", KIND_CLASS[kind]),
                  c.slotStart === nowSlot && "outline outline-2 -outline-offset-2 outline-primary",
                );
                const inner = cn(
                  "flex w-full items-center rounded-xl border-l-4 px-3 py-2",
                  KIND_CLASS[kind],
                  BAR_CLASS[kind],
                );
                const when = `${col.label}${col.sublabel ? `, ${col.sublabel}` : ""}, ${hour12(c.hour)}`;
                // A walk-in can be added from this hour on, including the one under way.
                const addable = !c.booking && (kind === "available" || (kind === "past" && c.slotStart === nowSlot));
                if (addable) {
                  return (
                    <div key={col.key} role="cell" className={cn(className, "p-0")}>
                      <AddWalkIn
                        courtId={col.courtId}
                        startsAt={c.slotStart}
                        maxHours={openRun(col, c.hour)}
                        when={when}
                        label={`${label}. Add a walk-in.`}
                        className="flex h-full min-h-14 w-full items-center justify-between gap-2 px-3 py-1 text-left hover:bg-primary-light"
                      >
                        <span className="text-xs tabular-nums">{c.rate !== null ? peso(c.rate) : ""}</span>
                        <Icon name="plus" className="h-4 w-4 text-primary" />
                      </AddWalkIn>
                    </div>
                  );
                }
                if (c.booking?.isWalkIn) {
                  return (
                    <div key={col.key} role="cell" className={className}>
                      <WalkInDetails
                        id={c.booking.id}
                        name={c.booking.playerName ?? "Walk-in"}
                        when={`${col.label}, ${timeRange(c.booking.startsAt, c.booking.endsAt)}`}
                        label={label}
                        className={cn(inner, "text-left")}
                      >
                        <CellBody c={c} kind={kind} />
                      </WalkInDetails>
                    </div>
                  );
                }
                return c.booking && !c.booking.isExternal ? (
                  <div key={col.key} role="cell" className={className}>
                    <Link href={`/owner/bookings/${c.booking.id}`} aria-label={label} className={inner}>
                      <CellBody c={c} kind={kind} />
                    </Link>
                  </div>
                ) : (
                  <div key={col.key} role="cell" aria-label={label} className={className}>
                    {hasBooking ? (
                      <span className={inner}>
                        <CellBody c={c} kind={kind} />
                      </span>
                    ) : (
                      <CellBody c={c} kind={kind} />
                    )}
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
