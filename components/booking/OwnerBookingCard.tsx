import Link from "next/link";
import { BookingStatusBadge } from "@/components/booking/BookingBits";
import { DecisionForm } from "@/components/booking/DecisionForm";
import { Icon } from "@/components/layout/Icon";
import { ResponseCountdown } from "@/components/booking/ResponseCountdown";
import type { OwnerBooking } from "@/lib/bookings/queries";
import { bookedBy, bookingName, playerRecordText, bookingTimeLabel, CANCEL_REASON_LABELS, effectiveStatus, hoursLabel, PAYMENT_METHOD_LABELS, PAYMENT_STATUS_LABELS } from "@/lib/bookings/status";
import { peso } from "@/lib/schedule";
import { formatPhMobile } from "@/lib/validators/profile";
import { cn } from "@/lib/cn";
import { withParams } from "@/lib/url";

/**
 * One booking from the owner's side. Pending requests show the live
 * countdown and Accept / Reject right on the card.
 */
export function OwnerBookingCard({
  booking,
  now,
  returnTo,
  record,
}: {
  booking: OwnerBooking;
  now: Date;
  returnTo: string;
  /** The player's no-show and unpaid history, shown before the owner decides. */
  record?: { noShows: number; unpaidPast: number } | null;
}) {
  const status = effectiveStatus(booking.status, booking.respond_by, now);
  const pending = status === "pending";
  const player = booking.player;
  const account = bookedBy(booking);
  const history = playerRecordText(record);

  return (
    <article
      className={cn(
        "space-y-3 rounded-card border bg-surface p-4",
        pending ? "border-pending/40 shadow-sm" : "border-border",
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <Link
            href={withParams(`/owner/bookings/${booking.id}`, { from: returnTo })}
            className="inline-flex min-h-11 items-center font-semibold hover:underline"
          >
            {bookingTimeLabel(booking.starts_at, booking.ends_at)}
          </Link>
          <p className="text-sm text-muted">
            {booking.court.venue.name} · {booking.court.name}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {pending && booking.respond_by && <ResponseCountdown respondBy={booking.respond_by} className="text-sm" />}
          <BookingStatusBadge status={status} audience="owner" />
        </div>
      </div>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-4">
        <div>
          <dt className="text-xs text-muted">Player</dt>
          <dd className="font-medium">
            {bookingName(booking)}
            {account && <span className="block text-xs font-normal text-muted">booked by {account}</span>}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted">Mobile</dt>
          <dd>
            {player?.mobile_number ? (
              <a href={`tel:${player.mobile_number}`} className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-primary hover:underline">
                <Icon name="phone" className="h-4 w-4" />
                {formatPhMobile(player.mobile_number)}
              </a>
            ) : (
              "—"
            )}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted">Total</dt>
          <dd className="font-medium">
            {peso(booking.total_amount)} · {hoursLabel(booking.hours)}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted">Payment</dt>
          <dd>
            {PAYMENT_METHOD_LABELS[booking.payment_method]}
            {(status === "accepted" || status === "auto_accepted") && booking.payment_status !== "unpaid" && (
              <> · {PAYMENT_STATUS_LABELS[booking.payment_status]}</>
            )}
            {booking.is_no_show && <span className="font-semibold text-error"> · No-show</span>}
          </dd>
        </div>
      </dl>
      {status === "cancelled_by_owner" && booking.cancel_reason && (
        <p className="text-sm text-muted">
          {booking.closure_id ? "Closure" : "Cancelled"}: {CANCEL_REASON_LABELS[booking.cancel_reason]}
          {booking.cancel_note && ` · ${booking.cancel_note}`}
        </p>
      )}
      {(status === "accepted" || status === "auto_accepted") && booking.original_ends_at && booking.cancel_reason && (
        <p className="text-sm text-muted">
          Ended early: {CANCEL_REASON_LABELS[booking.cancel_reason]}
          {booking.cancel_note && ` · ${booking.cancel_note}`}
        </p>
      )}
      {status === "rejected" && booking.rejection_reason && <p className="text-sm text-muted">Rejected: {booking.rejection_reason}</p>}
      {pending && history && <p className="text-sm font-semibold text-error">This player has {history}.</p>}
      {pending && <DecisionForm id={booking.id} returnTo={returnTo} />}
    </article>
  );
}
