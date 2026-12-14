import Link from "next/link";
import { BookingStatusBadge } from "@/components/booking/BookingBits";
import { DecisionForm } from "@/components/booking/DecisionForm";
import { ResponseCountdown } from "@/components/booking/ResponseCountdown";
import type { OwnerBooking, OwnerSheetReservation } from "@/lib/bookings/queries";
import { bookingTimeLabel, CANCEL_REASON_LABELS, effectiveStatus, hoursLabel, PAYMENT_METHOD_LABELS, PAYMENT_STATUS_LABELS } from "@/lib/bookings/status";
import { peso } from "@/lib/schedule";
import { formatPhMobile } from "@/lib/validators/profile";
import { cn } from "@/lib/cn";

/**
 * One booking from the owner's side. Pending requests show the live
 * countdown and Accept / Reject right on the card.
 */
export function OwnerBookingCard({ booking, now, returnTo }: { booking: OwnerBooking; now: Date; returnTo: string }) {
  const status = effectiveStatus(booking.status, booking.respond_by, now);
  const pending = status === "pending";
  const player = booking.player;

  return (
    <article
      className={cn(
        "space-y-3 rounded-card border bg-surface p-4",
        pending ? "border-pending/40 shadow-sm" : "border-border",
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <Link href={`/owner/bookings/${booking.id}`} className="font-semibold hover:underline">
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
          <dd className="font-medium">{player?.full_name ?? "Player"}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted">Mobile</dt>
          <dd>
            {player?.mobile_number ? (
              <a href={`tel:${player.mobile_number}`} className="text-primary hover:underline">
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
      {status === "rejected" && booking.rejection_reason && <p className="text-sm text-muted">Rejected: {booking.rejection_reason}</p>}
      {pending && <DecisionForm id={booking.id} returnTo={returnTo} />}
    </article>
  );
}

/** A reservation imported from Google Sheets. It is edited in the sheet, so there is nothing to act on here. */
export function OwnerSheetCard({ reservation }: { reservation: OwnerSheetReservation }) {
  const hours = (Date.parse(reservation.ends_at) - Date.parse(reservation.starts_at)) / 3_600_000;

  return (
    <article className="space-y-3 rounded-card border border-border bg-surface p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-semibold">{bookingTimeLabel(reservation.starts_at, reservation.ends_at)}</p>
          <p className="text-sm text-muted">
            {reservation.court.venue.name} · {reservation.court.name}
          </p>
        </div>
        <span className="rounded-full bg-booked-soft px-2.5 py-1 text-xs font-semibold text-booked">■ Google Sheets</span>
      </div>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-4">
        <div>
          <dt className="text-xs text-muted">Name</dt>
          <dd className="break-words font-medium">{reservation.name}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted">Total</dt>
          <dd className="font-medium">
            {reservation.total_amount === null ? "No rate set" : peso(reservation.total_amount)} · {hoursLabel(hours)}
          </dd>
        </div>
        {reservation.notes && (
          <div className="col-span-2">
            <dt className="text-xs text-muted">Notes</dt>
            <dd className="break-words">{reservation.notes}</dd>
          </div>
        )}
      </dl>
    </article>
  );
}
