import Link from "next/link";
import { cn } from "@/lib/cn";
import { PAYMENT_STATUS_LABELS } from "@/lib/bookings/status";
import { cellKind, visibleHours, type CellKind, type GridCell, type GridColumn } from "@/lib/owner/calendar";
import { hour12, peso } from "@/lib/schedule";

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
  { kind: "external", label: "Reserved outside the app", mark: "■" },
  { kind: "pending", label: "Request (respond now)", mark: "!" },
  { kind: "open_play", label: "Open Play", mark: "◆" },
  { kind: "closed", label: "Closed", mark: "✕" },
  { kind: "available", label: "Open, ₱/hour", mark: "" },
  { kind: "unavailable", label: "Not bookable yet", mark: "–" },
  { kind: "outside", label: "Outside hours", mark: "" },
];

function describe(c: GridCell, kind: CellKind): string {
  const time = `${hour12(c.hour)} to ${hour12((c.hour + 1) % 24)}`;
  const b = c.booking;
  switch (kind) {
    case "external":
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

function CellBody({ c, kind }: { c: GridCell; kind: CellKind }) {
  const b = c.booking;
  if (b) {
    if (!c.isBookingStart) return <span aria-hidden="true" className="block h-full border-l-2 border-current/40 pl-1 text-xs opacity-70">↳</span>;
    return (
      <span className="block min-w-0 leading-tight">
        <span className="block truncate text-xs font-semibold">
          {kind === "pending" ? "! " : kind === "open_play" ? "◆ " : kind === "external" ? "■ " : ""}
          {b.playerName ?? "Player"}
        </span>
        <span className="block truncate text-[11px] opacity-80">
          {kind === "pending" ? "Request" : kind === "open_play" ? "Open Play" : kind === "external" ? "Outside app" : PAYMENT_STATUS_LABELS[b.paymentStatus]}
        </span>
      </span>
    );
  }
  if (kind === "closed") return <span className="block truncate text-xs">✕ {c.closedReason ?? "Closed"}</span>;
  if (kind === "available" && c.rate !== null) return <span className="text-xs tabular-nums">{peso(c.rate)}</span>;
  if (kind === "unavailable") return <span className="text-xs">–</span>;
  return null;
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
    <div className="max-h-[70vh] overflow-auto rounded-card border border-border bg-surface">
      <div role="table" aria-label="Schedule" className="grid min-w-max text-sm" style={{ gridTemplateColumns: template }}>
        <div role="row" className="contents">
          <div role="columnheader" className="sticky left-0 top-0 z-20 border-b border-border bg-surface px-2 py-2 text-xs text-muted">
            Time
          </div>
          {columns.map((col) => (
            <div
              key={col.key}
              role="columnheader"
              className="sticky top-0 z-10 border-b border-l border-border bg-surface px-2 py-2"
            >
              <span className="block truncate font-semibold">{col.label}</span>
              {col.sublabel && <span className="block truncate text-xs text-muted">{col.sublabel}</span>}
            </div>
          ))}
        </div>

        {hours.map((hour) => {
          const isNow = !!nowSlot && columns.some((col) => col.cells[hour]?.slotStart === nowSlot);
          return (
            <div role="row" key={hour} className="contents">
              <div
                role="rowheader"
                className={cn(
                  "sticky left-0 z-10 border-b border-border bg-surface px-2 py-1 text-xs tabular-nums",
                  isNow ? "font-semibold text-primary" : "text-muted",
                )}
              >
                {hour12(hour)}
                {isNow && <span className="block text-[10px] uppercase tracking-wide">Now</span>}
              </div>
              {columns.map((col) => {
                const c = col.cells[hour];
                const kind = cellKind(c);
                const label = `${col.label}${col.sublabel ? `, ${col.sublabel}` : ""}, ${describe(c, kind)}`;
                const className = cn(
                  "flex min-h-12 items-center border-b border-l border-border px-2 py-1",
                  KIND_CLASS[kind],
                  c.slotStart === nowSlot && "outline outline-2 -outline-offset-2 outline-primary",
                );
                return c.booking && !c.booking.isExternal ? (
                  <Link key={col.key} role="cell" href={`/owner/bookings/${c.booking.id}`} aria-label={label} className={className}>
                    <CellBody c={c} kind={kind} />
                  </Link>
                ) : (
                  <div key={col.key} role="cell" aria-label={label} className={className}>
                    <CellBody c={c} kind={kind} />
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
    <ul className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-muted" aria-label="Legend">
      {OWNER_CALENDAR_LEGEND.map((l) => (
        <li key={l.kind} className="flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className={cn(
              "inline-flex h-5 w-6 items-center justify-center rounded border border-border text-[10px] font-bold",
              KIND_CLASS[l.kind],
            )}
          >
            {l.mark}
          </span>
          {l.label}
        </li>
      ))}
    </ul>
  );
}
