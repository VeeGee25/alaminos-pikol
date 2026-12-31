import Link from "next/link";
import type { ReactNode } from "react";
import { BookingStatusBadge } from "@/components/booking/BookingBits";
import { OwnerBookingCard } from "@/components/booking/OwnerBookingCard";
import { Icon, type IconName } from "@/components/layout/Icon";
import { RowMenu } from "@/components/owner/RowMenu";
import type { OwnerListItem } from "@/lib/bookings/queries";
import { CANCEL_REASON_LABELS, effectiveStatus, hoursLabel, PAYMENT_STATUS_LABELS } from "@/lib/bookings/status";
import { peso } from "@/lib/schedule";
import { formatManila, manilaDateString } from "@/lib/time";
import { cn } from "@/lib/cn";
import { formatPhMobile } from "@/lib/validators/profile";

const cols = "lg:grid-cols-[1.4fr_1.4fr_1.2fr_0.7fr_1fr_2.75rem]";
const menuItem = "flex min-h-11 items-center rounded-lg px-3 font-medium hover:bg-primary-light";

function Cell({ icon, title, sub }: { icon?: IconName; title: ReactNode; sub?: ReactNode }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      {icon && <Icon name={icon} className="h-6 w-6 shrink-0 text-primary" />}
      <div className="min-w-0">
        <div className="break-words font-semibold">{title}</div>
        {sub && <div className="break-words text-sm text-muted">{sub}</div>}
      </div>
    </div>
  );
}

/** "7:00 PM – 10:00 PM", naming the end day when the booking crosses midnight. */
function timeRange(startsAt: string, endsAt: string): string {
  const sameDay = manilaDateString(startsAt) === manilaDateString(new Date(Date.parse(endsAt) - 1));
  return `${formatManila(startsAt, "h:mm a")} – ${formatManila(endsAt, sameDay ? "h:mm a" : "EEE h:mm a")}`;
}

type Records = Record<string, { noShows: number; unpaidPast: number } | null>;

function BookingRow({ item, now, returnTo, records }: { item: OwnerListItem; now: Date; returnTo: string; records: Records }) {
  const row = item.source === "app" ? item.booking : item.reservation;
  const booking = item.source === "app" ? item.booking : null;
  const status = booking && effectiveStatus(booking.status, booking.respond_by, now);
  const name = item.source === "app" ? (item.booking.player?.full_name ?? "Player") : item.reservation.name;
  const hours = booking ? booking.hours : (Date.parse(row.ends_at) - Date.parse(row.starts_at)) / 3_600_000;
  const day = formatManila(row.starts_at, "EEE, MMM d, yyyy");
  const mobile = booking?.player?.mobile_number;

  // A waiting request shows the decision first, as on the home page.
  if (booking && status === "pending") {
    return (
      <li className="border-t border-border p-3">
        <OwnerBookingCard booking={booking} now={now} returnTo={returnTo} record={records[booking.booked_by]} />
      </li>
    );
  }

  let note: ReactNode = null;
  if (item.source === "sheet") note = item.reservation.notes;
  else if (status === "rejected" && booking?.rejection_reason) note = `Rejected: ${booking.rejection_reason}`;
  else if (status === "cancelled_by_owner" && booking?.cancel_reason) {
    note = `${booking.closure_id ? "Closure" : "Cancelled"}: ${CANCEL_REASON_LABELS[booking.cancel_reason]}${booking.cancel_note ? ` · ${booking.cancel_note}` : ""}`;
  }

  if ((status === "accepted" || status === "auto_accepted") && booking?.original_ends_at && booking.cancel_reason) {
    note = `Ended early: ${CANCEL_REASON_LABELS[booking.cancel_reason]}${booking.cancel_note ? ` · ${booking.cancel_note}` : ""}`;
  }

  const paid =
    booking && (status === "accepted" || status === "auto_accepted") && booking.payment_status !== "unpaid"
      ? PAYMENT_STATUS_LABELS[booking.payment_status]
      : null;

  return (
    <li className="space-y-3 border-t border-border p-5">
      <div className={`grid items-center gap-3 sm:grid-cols-2 ${cols}`}>
        <Cell icon="calendar" title={day} sub={timeRange(row.starts_at, row.ends_at)} />
        <Cell icon="court" title={row.court.venue.name} sub={row.court.name} />
        <Cell icon="user" title={<span className="font-medium">{name}</span>} sub={note} />
        <Cell
          title={row.total_amount === null ? "No rate set" : peso(row.total_amount)}
          sub={
            <>
              {hoursLabel(hours)}
              {paid && ` · ${paid}`}
              {booking?.is_no_show && <span className="font-semibold text-error"> · No-show</span>}
            </>
          }
        />
        <div>
          {status ? (
            <BookingStatusBadge status={status} audience="owner" />
          ) : (
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-booked-soft px-3 py-1.5 text-xs font-semibold text-booked">
              <Icon name={item.source === "sheet" && item.reservation.source === "walk_in" ? "user" : "sheet"} className="h-4 w-4" />
              {item.source === "sheet" && item.reservation.source === "walk_in" ? "Walk-in" : "Google Sheets"}
            </span>
          )}
        </div>
        <RowMenu label={`Actions for ${name}, ${day}`}>
          {booking ? (
            <>
              <Link href={`/owner/bookings/${booking.id}`} className={menuItem}>
                View booking
              </Link>
              {mobile && (
                <a href={`tel:${mobile}`} className={menuItem}>
                  Call {formatPhMobile(mobile)}
                </a>
              )}
            </>
          ) : (
            <>
              <Link href={`/owner/calendar?venue=${row.court.venue.id}&date=${manilaDateString(row.starts_at)}&court=${row.court_id}`} className={menuItem}>
                Show on calendar
              </Link>
              <p className="px-3 py-2 text-xs text-muted">
                {item.source === "sheet" && item.reservation.source === "walk_in"
                  ? "To remove it, tap it on the calendar."
                  : "To change it, edit your Google Sheet."}
              </p>
            </>
          )}
        </RowMenu>
      </div>
    </li>
  );
}

export function BookingTable({
  items,
  now,
  returnTo,
  records = {},
}: {
  items: OwnerListItem[];
  now: Date;
  returnTo: string;
  records?: Records;
}) {
  return (
    <div className="rounded-card border border-border bg-surface shadow-sm">
      <div
        aria-hidden="true"
        className={cn(
          "hidden gap-3 rounded-t-card bg-primary-light/60 px-5 py-4 text-sm font-semibold",
          // Waiting requests are cards, so a list of only those has no columns to name.
          items.some((i) => i.source === "sheet" || effectiveStatus(i.booking.status, i.booking.respond_by, now) !== "pending") && `lg:grid ${cols}`,
        )}
      >
        <span>Date &amp; Time</span>
        <span>Booking Details</span>
        <span>Booked by</span>
        <span>Total</span>
        <span>Status</span>
      </div>
      <ul className="[&>li:first-child]:border-t-0">
        {items.map((item) => (
          <BookingRow key={item.id} item={item} now={now} returnTo={returnTo} records={records} />
        ))}
      </ul>
    </div>
  );
}
