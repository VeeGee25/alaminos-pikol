import Link from "next/link";
import type { ReactNode } from "react";
import { BookingStatusBadge } from "@/components/booking/BookingBits";
import { OwnerBookingCard } from "@/components/booking/OwnerBookingCard";
import { Icon, type IconName } from "@/components/layout/Icon";
import { RowMenu } from "@/components/owner/RowMenu";
import { Badge } from "@/components/ui/Badge";
import type { OwnerListItem } from "@/lib/bookings/queries";
import { bookedBy, bookingName, CANCEL_REASON_LABELS, effectiveStatus, hoursLabel } from "@/lib/bookings/status";
import { needsPayment } from "@/lib/owner/booking-list";
import { peso } from "@/lib/schedule";
import { formatManila, manilaDateString } from "@/lib/time";
import { cn } from "@/lib/cn";
import { formatPhMobile } from "@/lib/validators/profile";
import { withParams } from "@/lib/url";

const cols = "lg:grid-cols-[1.4fr_1.4fr_1.2fr_0.7fr_1fr_2.75rem]";
const menuItem = "flex min-h-11 items-center rounded-lg px-3 font-medium hover:bg-primary-light";

function Cell({ icon, title, sub }: { icon?: IconName; title: ReactNode; sub?: ReactNode }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      {icon && <Icon name={icon} className="h-6 w-6 shrink-0 text-primary max-lg:hidden" />}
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

function BookingRow({ item, now, returnTo }: { item: OwnerListItem; now: Date; returnTo: string }) {
  const row = item.source === "app" ? item.booking : item.reservation;
  const booking = item.source === "app" ? item.booking : null;
  const status = booking && effectiveStatus(booking.status, booking.respond_by, now);
  const confirmed = status === "accepted" || status === "auto_accepted";
  const name = item.source === "app" ? bookingName(item.booking) : item.reservation.name;
  const account = item.source === "app" ? bookedBy(item.booking) : null;
  const hours = booking ? booking.hours : (Date.parse(row.ends_at) - Date.parse(row.starts_at)) / 3_600_000;
  const day = formatManila(row.starts_at, "EEE, MMM d, yyyy");
  const mobile = booking?.player?.mobile_number;
  const bookingHref = booking && withParams(`/owner/bookings/${booking.id}`, { from: returnTo });
  const due = needsPayment(item, now);

  let note: ReactNode = null;
  if (item.source === "sheet") note = item.reservation.notes;
  else if (status === "rejected" && booking?.rejection_reason) note = `Rejected: ${booking.rejection_reason}`;
  else if (status === "cancelled_by_owner" && booking?.cancel_reason) {
    note = `${booking.closure_id ? "Closure" : "Cancelled"}: ${CANCEL_REASON_LABELS[booking.cancel_reason]}${booking.cancel_note ? ` · ${booking.cancel_note}` : ""}`;
  }

  if (confirmed && booking?.original_ends_at && booking.cancel_reason) {
    note = `Ended early: ${CANCEL_REASON_LABELS[booking.cancel_reason]}${booking.cancel_note ? ` · ${booking.cancel_note}` : ""}`;
  }

  // For a confirmed booking the open question is the money, so the badge answers that.
  let badge: ReactNode;
  if (!status) {
    const walkIn = item.source === "sheet" && item.reservation.source === "walk_in";
    badge = (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-booked-soft px-3 py-1.5 text-xs font-semibold text-booked">
        <Icon name={walkIn ? "user" : "sheet"} className="h-4 w-4" />
        {walkIn ? "Walk-in" : "Google Sheets"}
      </span>
    );
  } else if (confirmed && booking && booking.payment_status !== "not_applicable") {
    badge = booking.is_no_show ? (
      <Badge tone="error">No-show</Badge>
    ) : booking.payment_status === "paid" ? (
      <Badge tone="success">Paid</Badge>
    ) : booking.payment_status === "proof_submitted" ? (
      <Badge tone="warning">Proof sent</Badge>
    ) : (
      <Badge tone={due ? "warning" : "neutral"}>{due ? "Unpaid" : "Pays after game"}</Badge>
    );
  } else {
    badge = <BookingStatusBadge status={status} audience="owner" />;
  }

  const action = due && bookingHref && (
    <Link
      href={bookingHref}
      className="inline-flex min-h-11 items-center text-sm font-semibold text-primary underline underline-offset-4"
    >
      {booking.payment_status === "proof_submitted" ? "Check proof" : "Record payment"}
    </Link>
  );

  const menu = (
    <RowMenu label={`Actions for ${name}, ${day}`}>
      {booking ? (
        <>
          <Link href={bookingHref!} className={menuItem}>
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
  );

  const who = (
    <>
      {name}
      {account && <span className="text-muted"> · booked by {account}</span>}
    </>
  );
  const dateLink = (children: ReactNode) =>
    bookingHref ? (
      <Link href={bookingHref} className="inline-flex min-h-11 items-center underline-offset-4 hover:underline">
        {children}
      </Link>
    ) : (
      children
    );
  const total = row.total_amount === null ? "No rate set" : peso(row.total_amount);

  return (
    <li className="border-t border-border p-4 lg:p-5">
      {/* Phones: two lines and the money. */}
      <div className="flex items-start gap-2 lg:hidden">
        <div className="min-w-0 flex-1">
          <div className="font-semibold">{dateLink(`${formatManila(row.starts_at, "EEE, MMM d")} · ${timeRange(row.starts_at, row.ends_at)}`)}</div>
          <p className="break-words text-sm font-medium">{who}</p>
          <p className="break-words text-sm text-muted">
            {row.court.venue.name} · {row.court.name} · {total}
          </p>
          {note && <p className="break-words text-sm text-muted">{note}</p>}
          <div className="mt-1 flex flex-wrap items-center gap-x-3">
            {badge}
            {action}
          </div>
        </div>
        {menu}
      </div>

      <div className={`hidden items-center gap-3 lg:grid ${cols}`}>
        <Cell icon="calendar" title={dateLink(day)} sub={timeRange(row.starts_at, row.ends_at)} />
        <Cell icon="court" title={row.court.venue.name} sub={row.court.name} />
        <Cell icon="user" title={<span className="font-medium">{who}</span>} sub={note} />
        <Cell title={total} sub={hoursLabel(hours)} />
        <div>
          {badge}
          {action && <div>{action}</div>}
        </div>
        {menu}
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
  // Waiting requests are decision cards of their own, above the table of everything else.
  const waiting = items.flatMap((i) =>
    i.source === "app" && effectiveStatus(i.booking.status, i.booking.respond_by, now) === "pending" ? [i.booking] : [],
  );
  const rest = items.filter((i) => !waiting.some((b) => b.id === i.id));
  return (
    <div className="space-y-4">
      {waiting.length > 0 && (
        <ul className="space-y-3">
          {waiting.map((b) => (
            <li key={b.id}>
              <OwnerBookingCard booking={b} now={now} returnTo={returnTo} record={records[b.booked_by]} />
            </li>
          ))}
        </ul>
      )}
      {rest.length > 0 && (
        <div className="rounded-card border border-border bg-surface shadow-sm">
          <div
            aria-hidden="true"
            className={cn("hidden gap-3 rounded-t-card bg-primary-light/60 px-5 py-4 text-sm font-semibold lg:grid", cols)}
          >
            <span>Date &amp; Time</span>
            <span>Booking Details</span>
            <span>Name</span>
            <span>Total</span>
            <span>Status</span>
          </div>
          <ul className="max-lg:[&>li:first-child]:border-t-0">
            {rest.map((item) => (
              <BookingRow key={item.id} item={item} now={now} returnTo={returnTo} />
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
