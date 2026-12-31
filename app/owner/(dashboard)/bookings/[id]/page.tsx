import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { PageSkeleton } from "@/components/auth/RoleGate";
import { BookingStatusBadge, PriceBreakdown } from "@/components/booking/BookingBits";
import { DecisionForm } from "@/components/booking/DecisionForm";
import { OwnerCancelForm } from "@/components/booking/CancelForms";
import { OwnerDecidedBanner } from "@/components/booking/OwnerDecidedBanner";
import { LiveBookings } from "@/components/booking/LiveBookings";
import { OwnerPaymentPanel, PaymentBanner, PaymentStatusBadge } from "@/components/payments/PaymentCards";
import { getPlayerRecord } from "@/lib/payments/queries";
import { getSessionForBooking } from "@/lib/open-play/queries";
import { ResponseCountdown } from "@/components/booking/ResponseCountdown";
import { Alert } from "@/components/ui/Alert";
import { Card } from "@/components/ui/Card";
import { requireRole } from "@/lib/auth/guards";
import { getOwnerBooking } from "@/lib/bookings/queries";
import {
  bookedBy,
  bookingName,
  playerRecordText,
  CANCEL_REASON_LABELS,
  bookingTimeLabel,
  effectiveStatus,
  PAYMENT_METHOD_LABELS,
} from "@/lib/bookings/status";
import { peso } from "@/lib/schedule";
import { formatManila } from "@/lib/time";
import { formatPhMobile } from "@/lib/validators/profile";
import { safeNextPath } from "@/lib/validators/auth";
import { withParams } from "@/lib/url";
import { PageHeader } from "@/components/owner/PageHeader";
import { EditorSection } from "@/components/owner/EditorSection";

export const metadata: Metadata = { title: "Booking" };

type Props = PageProps<"/owner/bookings/[id]">;

async function OwnerBookingDetail({ params, searchParams }: Props) {
  const { id } = await params;
  const { userId } = await requireRole("owner", `/owner/bookings/${id}`);
  if (!z.guid().safeParse(id).success) notFound();
  const booking = await getOwnerBooking(id, userId);
  if (!booking) notFound();
  const { decided, payment, from } = await searchParams;
  // Back to wherever the owner came from: a list page, a filter or the calendar.
  const origin = safeNextPath(typeof from === "string" ? from : null, "/owner/bookings");
  const back = origin.startsWith("/owner") ? origin : "/owner/bookings";
  const here = withParams(`/owner/bookings/${id}`, { from: back });
  const [record, openPlay] = await Promise.all([
    getPlayerRecord(booking.booked_by),
    booking.is_open_play ? getSessionForBooking(booking.id) : Promise.resolve(null),
  ]);

  const now = new Date();
  const status = effectiveStatus(booking.status, booking.respond_by, now);
  const cancellable = (status === "accepted" || status === "auto_accepted") && new Date(booking.ends_at) > now;
  const player = booking.player;
  const name = bookingName(booking);
  const account = bookedBy(booking);
  const history = playerRecordText(record);
  const total = peso(booking.total_amount);
  const moneyNote =
    booking.payment_status === "paid"
      ? `${total} was already paid. Cancelling doesn't send it back: return it to the player yourself.`
      : booking.payment_status === "proof_submitted"
        ? `The player sent proof of ${total}. Check your GCash, and return the money if it arrived.`
        : null;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Booking"
        back={{ href: back, label: back.startsWith("/owner/calendar") ? "Calendar" : "Bookings" }}
      />
      <LiveBookings filter={`id=eq.${booking.id}`} />
      <OwnerDecidedBanner value={decided} booking={booking.id} />
      <PaymentBanner value={payment} />

      <Card className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-sm text-muted">
              {booking.court.venue.name} · {booking.court.name}
            </p>
            <h2 className="text-xl font-bold">{bookingTimeLabel(booking.starts_at, booking.ends_at)}</h2>
          </div>
          <BookingStatusBadge status={status} audience="owner" />
        </div>

        {status === "pending" && booking.respond_by && (
          <div className="space-y-3 rounded-xl bg-pending-soft p-4">
            <p className="text-sm font-semibold text-pending">
              <ResponseCountdown respondBy={booking.respond_by} /> to respond. After that it&apos;s accepted
              automatically.
            </p>
            <p className="text-sm">
              <span className="font-semibold">{name}</span>
              {account && ` · booked by ${account}`}
              {" · "}
              {PAYMENT_METHOD_LABELS[booking.payment_method]}
              {player?.mobile_number && (
                <>
                  {" · "}
                  <a href={`tel:${player.mobile_number}`} className="inline-flex min-h-11 items-center font-semibold text-primary underline">
                    Call {formatPhMobile(player.mobile_number)}
                  </a>
                </>
              )}
              {history && <span className="block font-semibold text-error">This player has {history}.</span>}
            </p>
            <DecisionForm id={booking.id} returnTo={here} />
          </div>
        )}
        {status === "rejected" && booking.rejection_reason && (
          <Alert tone="info">You rejected this request: {booking.rejection_reason}</Alert>
        )}
        {status === "cancelled_by_owner" && (
          <Alert tone="info">
            {booking.closure_id ? "Cancelled by a court closure" : "You cancelled this booking"}
            {booking.cancel_reason && ` · ${CANCEL_REASON_LABELS[booking.cancel_reason]}`}
            {booking.cancel_note && `: ${booking.cancel_note}`}
          </Alert>
        )}
        {(status === "accepted" || status === "auto_accepted") && booking.original_ends_at && (
          <Alert tone="info">
            {booking.closure_id ? "Ended early by a court closure" : "You ended this booking early"}
            {booking.cancel_reason && ` · ${CANCEL_REASON_LABELS[booking.cancel_reason]}`}
            {booking.cancel_note && `: ${booking.cancel_note}`}. Charged {peso(Number(booking.total_amount))} instead of{" "}
            {peso(Number(booking.original_total))}.
          </Alert>
        )}
        {status === "cancelled_by_owner" && booking.payment_status === "paid" && (
          <Alert tone="warning">{total} was paid for this booking. Return it to the player if you haven&apos;t.</Alert>
        )}
        {status === "cancelled_by_player" && booking.cancelled_at && (
          <Alert tone="info">The player cancelled on {formatManila(booking.cancelled_at, "MMM d, h:mm a")}.</Alert>
        )}

        {openPlay && (
          <Alert tone="info">
            {booking.booked_by === userId ? "Your Open Play session" : "The player opened this booking as Open Play"}:{" "}
            <Link href={`/open-play/${openPlay.id}`} className="font-semibold underline">
              {openPlay.title}
            </Link>
            {cancellable && ". Cancelling the booking cancels the session and notifies everyone who joined."}
          </Alert>
        )}

        <PriceBreakdown breakdown={booking.price_breakdown} total={booking.total_amount} hours={booking.hours} />
        {cancellable && (
          <div className="space-y-2 border-t border-border pt-4">
            <p className="text-sm text-muted">
              Need to cancel? The player sees your reason. A game in progress ends at the current hour and the hours
              played stay charged. To close the court for rain or maintenance, use{" "}
              <Link href="/owner/closures" className="font-medium text-primary hover:underline">
                Closures
              </Link>{" "}
              instead; it handles every booking in that time at once.
            </p>
            <OwnerCancelForm id={booking.id} returnTo={here} moneyNote={moneyNote} />
          </div>
        )}
      </Card>

      <EditorSection id="player" icon="user" title="Player">
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs text-muted">Name</dt>
            <dd className="font-medium">
              {name}
              {account && <span className="block text-xs font-normal text-muted">booked by {account}</span>}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted">Mobile</dt>
            <dd>
              {player?.mobile_number ? (
                <a href={`tel:${player.mobile_number}`} className="font-medium text-primary hover:underline">
                  {formatPhMobile(player.mobile_number)}
                </a>
              ) : (
                "—"
              )}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted">Requested</dt>
            <dd>{formatManila(booking.created_at, "MMM d, yyyy, h:mm a")}</dd>
          </div>
          {record && (
            <div>
              <dt className="text-xs text-muted">History (all venues)</dt>
              <dd className={history ? "font-medium text-error" : undefined}>{history ?? "No problems on record"}</dd>
            </div>
          )}
        </dl>
      </EditorSection>

      {(status === "accepted" || status === "auto_accepted") && booking.payment_status !== "not_applicable" && (
        <EditorSection
          id="payment"
          icon="wallet"
          title="Payment"
          action={<PaymentStatusBadge status={booking.payment_status} />}
        >
          <p className="text-sm">
            {PAYMENT_METHOD_LABELS[booking.payment_method]} · <span className="font-semibold">{peso(booking.total_amount)}</span>
            {booking.payment_method === "gcash_qr" && booking.payment_status === "unpaid" && new Date(booking.starts_at) > now && (
              <span className="text-muted"> · the player sends proof after the game starts</span>
            )}
          </p>
          <OwnerPaymentPanel booking={booking} now={now} returnTo={here} />
        </EditorSection>
      )}
    </div>
  );
}

export default function OwnerBookingPage(props: Props) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <OwnerBookingDetail {...props} />
    </Suspense>
  );
}
