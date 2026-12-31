import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { PageSkeleton } from "@/components/auth/RoleGate";
import { BookingStatusBadge, PriceBreakdown } from "@/components/booking/BookingBits";
import { LiveBookings } from "@/components/booking/LiveBookings";
import { PlayerCancelForm } from "@/components/booking/CancelForms";
import { PaymentBanner, PlayerPaymentCard } from "@/components/payments/PaymentCards";
import { ResponseCountdown } from "@/components/booking/ResponseCountdown";
import { OpenPlayStateBadge } from "@/components/open-play/OpenPlayBits";
import { HostOpenPlayForm } from "@/components/open-play/OpenPlayForms";
import { ReviewItem } from "@/components/reviews/ReviewBits";
import { ReviewForm } from "@/components/reviews/ReviewForms";
import { Alert } from "@/components/ui/Alert";
import { Button, LinkButton } from "@/components/ui/Button";
import { Icon } from "@/components/layout/Icon";
import { ShareBookingButton } from "@/components/booking/ShareBookingButton";
import { directionsUrl } from "@/lib/venues/constants";
import { Card } from "@/components/ui/Card";
import { requireUser } from "@/lib/auth/guards";
import { getMyBooking } from "@/lib/bookings/queries";
import {
  CANCEL_REASON_LABELS,
  playerCancelState,
  bookingTimeLabel,
  effectiveStatus,
  hoursLabel,
} from "@/lib/bookings/status";
import { canHostOpenPlay, openPlaySessionState, pricePerPersonLabel } from "@/lib/open-play/display";
import { getSessionForBooking } from "@/lib/open-play/queries";
import { reviewEligibility } from "@/lib/reviews/display";
import { getMyReviewForVenue } from "@/lib/reviews/queries";
import { peso } from "@/lib/schedule";
import { formatManila } from "@/lib/time";
import { formatPhMobile } from "@/lib/validators/profile";

export const metadata: Metadata = { title: "Booking" };

type Props = PageProps<"/bookings/[id]">;

async function BookingDetail({ params, searchParams }: Props) {
  const { id } = await params;
  const { userId } = await requireUser(`/bookings/${id}`);
  if (!z.guid().safeParse(id).success) notFound();
  const booking = await getMyBooking(id, userId);
  if (!booking) notFound();
  const { new: isNew, cancelled: justCancelled, payment, reviewed } = await searchParams;

  const now = new Date();
  const status = effectiveStatus(booking.status, booking.respond_by, now);
  const venue = booking.court.venue;
  const ended = new Date(booking.ends_at) <= now;
  const live = status === "pending" || status === "accepted" || status === "auto_accepted";
  const cancel = playerCancelState(status, booking.starts_at, venue.cancellation_cutoff_hours, now);
  // A request can always be withdrawn; once it's confirmed, the venue's cancellation rule takes over.
  const cutoffHours = venue.cancellation_cutoff_hours;
  const cutoffAt = new Date(new Date(booking.starts_at).getTime() - cutoffHours * 3600_000);
  const pendingCancelText =
    cutoffHours === 0
      ? "The venue hasn't confirmed yet, so you can cancel this request any time before it starts."
      : cutoffHours > 0 && cutoffAt > now
        ? `You can cancel in the app until ${formatManila(cutoffAt, "EEE, MMM d, h a")}.`
        : "You can cancel only while the venue hasn't confirmed. After that, it can't be cancelled in the app.";
  const openPlay = booking.is_open_play ? await getSessionForBooking(booking.id) : null;
  const canHost = canHostOpenPlay(status, booking.starts_at, booking.is_open_play, now);
  const summary = `${booking.court.name}, ${venue.name} · ${bookingTimeLabel(booking.starts_at, booking.ends_at)}`;
  const calendarStamp = (at: string) => new Date(at).toISOString().replace(/[-:]|\.\d{3}/g, "");
  const calendarUrl = `https://calendar.google.com/calendar/render?${new URLSearchParams({
    action: "TEMPLATE",
    text: `Pickleball: ${booking.court.name}, ${venue.name}`,
    dates: `${calendarStamp(booking.starts_at)}/${calendarStamp(booking.ends_at)}`,
    location: [venue.name, venue.address, venue.barangay].filter(Boolean).join(", "),
  })}`;
  const myReview = ended && live ? await getMyReviewForVenue(venue.id, userId) : null;
  const review = reviewEligibility(
    {
      status,
      endsAt: booking.ends_at,
      isNoShow: booking.is_no_show,
      paymentStatus: booking.payment_status,
      hasReview: !!myReview,
    },
    now,
  );

  return (
    <div className="space-y-5">
      <LiveBookings filter={`id=eq.${booking.id}`} />

      {isNew === "1" &&
        (status === "pending" ? (
          <Alert tone="success">Request sent. The venue has 5 minutes to respond, or it&apos;s confirmed automatically.</Alert>
        ) : live ? (
          <Alert tone="success">You&apos;re booked. See you on the court!</Alert>
        ) : null)}
      <PaymentBanner value={payment} />
      {reviewed === "1" && myReview && <Alert tone="success">Thanks for your review! It&apos;s now on the venue&apos;s page.</Alert>}
      {justCancelled === "1" && status === "cancelled_by_player" && (
        <Alert tone="success">Booking cancelled. The hours are open for others again.</Alert>
      )}

      <Card className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-sm text-muted">{venue.name}</p>
            <h2 className="text-xl font-bold">{booking.court.name}</h2>
          </div>
          <BookingStatusBadge status={status} />
        </div>

        <p className="text-lg font-semibold">{bookingTimeLabel(booking.starts_at, booking.ends_at)}</p>

        {status === "pending" && booking.respond_by && (
          <div className="rounded-xl bg-pending-soft p-4 text-sm text-pending">
            <p className="font-semibold">
              Waiting for the venue · <ResponseCountdown respondBy={booking.respond_by} />
            </p>
            <p className="mt-1">
              The slot is held for you. If the venue doesn&apos;t respond in time, your booking is confirmed automatically.
              We&apos;ll notify you of the answer.
            </p>
          </div>
        )}
        {status === "auto_accepted" && <p className="text-sm text-muted">Confirmed automatically.</p>}
        {status === "rejected" && (
          <Alert tone="error">
            <p className="font-semibold">The venue declined this request.</p>
            {booking.rejection_reason && <p className="mt-1">Reason: {booking.rejection_reason}</p>}
          </Alert>
        )}
        {status === "cancelled_by_owner" && (
          <Alert tone="error">
            <p className="font-semibold">
              {booking.closure_id ? "The venue closed the court at this time" : "The venue cancelled this booking"}
              {booking.cancel_reason && ` · ${CANCEL_REASON_LABELS[booking.cancel_reason]}`}
            </p>
            {booking.cancel_note && <p className="mt-1">{booking.cancel_note}</p>}
            <p className="mt-1">You don&apos;t need to pay for a cancelled booking.</p>
          </Alert>
        )}
        {live && booking.original_ends_at && (
          <Alert tone="info">
            <p className="font-semibold">
              The venue ended this booking early
              {booking.cancel_reason && ` · ${CANCEL_REASON_LABELS[booking.cancel_reason]}`}
            </p>
            {booking.cancel_note && <p className="mt-1">{booking.cancel_note}</p>}
            <p className="mt-1">
              You&apos;re charged {peso(Number(booking.total_amount))} for {hoursLabel(booking.hours)} instead of{" "}
              {peso(Number(booking.original_total))}. If you already paid more,{" "}
              {venue.contact_number ? `call the venue at ${formatPhMobile(venue.contact_number)}` : "ask at the venue"} about the difference.
            </p>
          </Alert>
        )}
        {status === "cancelled_by_player" && booking.cancelled_at && (
          <p className="text-sm text-muted">You cancelled this on {formatManila(booking.cancelled_at, "MMM d, h:mm a")}.</p>
        )}

        <PriceBreakdown breakdown={booking.price_breakdown} total={booking.total_amount} hours={booking.hours} />

        {(status === "rejected" || status === "cancelled_by_player" || status === "cancelled_by_owner") && (
          <LinkButton
            href={`/venues/${venue.slug}/courts/${booking.court.id}${ended ? "" : `?start=${encodeURIComponent(booking.starts_at)}`}`}
            fullWidth
          >
            Pick another time
          </LinkButton>
        )}
        {live && !ended && (
          <div className="flex flex-wrap gap-2">
            {venue.lat !== null && venue.lng !== null && (
              <LinkButton external href={directionsUrl(venue.lat, venue.lng)} target="_blank" rel="noreferrer" variant="secondary">
                <Icon name="navigate" className="h-4 w-4" />
                Get directions
              </LinkButton>
            )}
            <LinkButton external href={calendarUrl} target="_blank" rel="noreferrer" variant="secondary">
              <Icon name="calendarDays" className="h-4 w-4" />
              Add to Google Calendar
            </LinkButton>
            <ShareBookingButton text={summary} />
          </div>
        )}
      </Card>

      <PlayerPaymentCard booking={booking} now={now} />

      {review === "can_review" && (
        <Card className="space-y-3">
          <div>
            <h2 className="font-semibold">How was {venue.name}?</h2>
            <p className="text-sm text-muted">Your review helps other players pick a court.</p>
          </div>
          <ReviewForm venueId={venue.id} venueName={venue.name} returnTo={`/bookings/${booking.id}`} />
        </Card>
      )}
      {myReview && (
        <Card className="space-y-3">
          <h2 className="font-semibold">Your review</h2>
          <ReviewItem
            venueName={venue.name}
            r={{
              id: myReview.id,
              rating: myReview.rating,
              comment: myReview.comment,
              author: "You",
              createdAt: myReview.created_at,
              ownerReply: myReview.owner_reply,
              ownerRepliedAt: myReview.owner_replied_at,
            }}
          />
          {myReview.is_hidden && (
            <p className="text-xs text-muted">An admin hid this review, so it isn&apos;t shown on the venue page.</p>
          )}
        </Card>
      )}

      {openPlay ? (
        <Card className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">Open Play</h2>
            <OpenPlayStateBadge state={openPlaySessionState(openPlay.status, booking.starts_at, booking.ends_at, now)} />
          </div>
          <p className="text-sm">
            <span className="font-medium">{openPlay.title}</span>
            <span className="text-muted">
              {" "}
              · up to {openPlay.max_players} players · {pricePerPersonLabel(openPlay.price_per_person)}
            </span>
          </p>
          <Link href={`/open-play/${openPlay.id}`} className="text-sm font-semibold text-primary hover:underline">
            See who&apos;s going →
          </Link>
        </Card>
      ) : canHost ? (
        <Card className="space-y-3">
          <div>
            <h2 className="font-semibold">Need more players?</h2>
            <p className="text-sm text-muted">
              Open this booking as Open Play. Others can join until it starts and pay their share to you.
            </p>
          </div>
          <HostOpenPlayForm bookingId={booking.id} />
        </Card>
      ) : null}

      <Card className="space-y-3">
        <h2 className="font-semibold">Venue</h2>
        <div className="text-sm">
          <Link href={`/venues/${venue.slug}`} className="font-medium text-primary hover:underline">
            {venue.name}
          </Link>
          <p className="text-muted">
            {[venue.address, venue.barangay].filter(Boolean).join(", ")}
          </p>
          {venue.contact_number && (
            <p className="mt-1">
              Contact:{" "}
              <a href={`tel:${venue.contact_number}`} className="font-medium text-primary hover:underline">
                {formatPhMobile(venue.contact_number)}
              </a>
            </p>
          )}
        </div>
        {live && !ended && (
          <div className="space-y-3 border-t border-border pt-3 text-sm">
            <div className="space-y-1">
              <p className="font-semibold">Cancellation</p>
              <p className="text-muted">
                {cancel.kind === "can_cancel" && cancel.until === null
                  ? pendingCancelText
                  : cancel.kind === "can_cancel" && cancel.until
                    ? `You can cancel in the app until ${formatManila(cancel.until, "EEE, MMM d, h a")}.`
                    : cancel.kind === "too_late"
                      ? `The in-app cancellation window closed on ${formatManila(cancel.cutoffAt, "EEE, MMM d, h a")}. ${venue.contact_number ? `To cancel now, call the venue at ${formatPhMobile(venue.contact_number)}.` : "It can't be cancelled in the app now."}`
                      : cancel.kind === "no_cancellation"
                        ? `This venue doesn't allow cancellations, so confirmed bookings can't be cancelled in the app. ${venue.contact_number ? `If something comes up, call the venue at ${formatPhMobile(venue.contact_number)}.` : ""}`
                        : "This booking can no longer be cancelled."}
              </p>
              {venue.cancellation_policy_note && <p className="whitespace-pre-line text-muted">{venue.cancellation_policy_note}</p>}
            </div>
            {cancel.kind === "can_cancel" ? (
              <PlayerCancelForm id={booking.id} />
            ) : cancel.kind === "too_late" || cancel.kind === "no_cancellation" ? (
              <Button variant="secondary" disabled>
                Cancel booking
              </Button>
            ) : null}
          </div>
        )}
      </Card>

      <p className="text-xs text-muted">
        Booked {formatManila(booking.created_at, "MMM d, yyyy, h:mm a")} · Ref {booking.id.slice(0, 8).toUpperCase()}
      </p>
    </div>
  );
}

export default function BookingPage(props: Props) {
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Link href="/bookings" className="inline-flex min-h-11 items-center text-sm font-medium text-primary hover:underline">
        ← My bookings
      </Link>
      <h1 className="text-2xl font-bold">Your booking</h1>
      <Suspense fallback={<PageSkeleton />}>
        <BookingDetail {...props} />
      </Suspense>
    </div>
  );
}
