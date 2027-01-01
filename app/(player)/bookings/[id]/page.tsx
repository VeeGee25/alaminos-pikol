import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { PageSkeleton } from "@/components/auth/RoleGate";
import { PriceBreakdown } from "@/components/booking/BookingBits";
import { LiveBookings } from "@/components/booking/LiveBookings";
import { PlayerCancelForm } from "@/components/booking/CancelForms";
import { PaymentBanner, PlayerPaymentCard } from "@/components/payments/PaymentCards";
import { ResponseCountdown } from "@/components/booking/ResponseCountdown";
import { OpenPlayStateBadge } from "@/components/open-play/OpenPlayBits";
import { HostOpenPlayForm } from "@/components/open-play/OpenPlayForms";
import { ReviewItem } from "@/components/reviews/ReviewBits";
import { EditReview, ReviewForm } from "@/components/reviews/ReviewForms";
import { Alert } from "@/components/ui/Alert";
import { LinkButton } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { ReportProblemButton } from "@/components/reports/ReportProblemButton";
import { Icon } from "@/components/layout/Icon";
import { ShareBookingButton } from "@/components/booking/ShareBookingButton";
import { directionsUrl } from "@/lib/venues/constants";
import { Card } from "@/components/ui/Card";
import { ScrollToHash } from "@/components/ui/ScrollToHash";
import { requireUser } from "@/lib/auth/guards";
import { getMyBooking, venueIsOpen } from "@/lib/bookings/queries";
import {
  CANCEL_REASON_LABELS,
  playerCancelState,
  effectiveStatus,
  hoursLabel,
  playerStatus,
  playerTimeLabel,
  moneySent,
} from "@/lib/bookings/status";
import { canHostOpenPlay, googleCalendarUrl, openPlaySessionState, pricePerPersonLabel, suggestedTitle } from "@/lib/open-play/display";
import { getSessionForBooking, getTakenCounts } from "@/lib/open-play/queries";
import { reviewEligibility } from "@/lib/reviews/display";
import { getMyReviewForVenue } from "@/lib/reviews/queries";
import { peso } from "@/lib/schedule";
import { formatManila, manilaDateString } from "@/lib/time";
import { formatPhMobile } from "@/lib/validators/profile";

export const metadata: Metadata = { title: "Booking" };

type Props = PageProps<"/bookings/[id]">;

async function BookingDetail({ params, searchParams }: Props) {
  const { id } = await params;
  const { userId, profile } = await requireUser(`/bookings/${id}`);
  if (!z.guid().safeParse(id).success) notFound();
  const booking = await getMyBooking(id, userId);
  if (!booking) notFound();
  const { new: isNew, cancelled, payment, reviewed, host } = await searchParams;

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
        : "You can cancel only until the venue confirms. After that, it can't be cancelled in the app.";
  const openPlay = booking.is_open_play ? await getSessionForBooking(booking.id) : null;
  const canHost = canHostOpenPlay(status, booking.starts_at, booking.is_open_play, now);
  const when = playerTimeLabel(booking.starts_at, booking.ends_at, now);
  const summary = `${booking.court.name}, ${venue.name} · ${when}`;
  const venueOpen = venueIsOpen(venue);
  const confirmed = status === "accepted" || status === "auto_accepted";
  const badge = playerStatus(status, booking.starts_at, booking.ends_at, booking.is_no_show, now);
  const players = openPlay ? ((await getTakenCounts([openPlay.id]))[openPlay.id] ?? 0) : 0;
  const sessionNote =
    openPlay && openPlay.status !== "cancelled"
      ? `Your Open Play "${openPlay.title}" will be cancelled too${players > 0 ? `, and ${players} ${players === 1 ? "player" : "players"} will be told` : ""}.`
      : null;
  const backTab = !live ? "?tab=cancelled" : ended ? "?tab=past" : "";
  const calendarUrl = googleCalendarUrl({
    title: `Pickleball: ${booking.court.name}, ${venue.name}`,
    startsAt: booking.starts_at,
    endsAt: booking.ends_at,
    location: [venue.name, venue.address, venue.barangay].filter(Boolean).join(", "),
  });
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

  const callVenue = venue.contact_number ? (
    <LinkButton external href={`tel:${venue.contact_number}`} variant="secondary">
      <Icon name="phone" className="h-4 w-4" />
      Call the venue to cancel
    </LinkButton>
  ) : (
    <p className="text-muted">
      The venue hasn&apos;t listed a phone number.{" "}
      <ReportProblemButton
        className="inline-flex min-h-11 cursor-pointer items-center font-medium text-primary underline"
        message={`About booking ${booking.id.slice(0, 8).toUpperCase()} (${summary}): I need to cancel. `}
      >
        Send us a report
      </ReportProblemButton>
    </p>
  );
  // A game that has started can't be cancelled, so the section goes with it.
  const cancellation = live && new Date(booking.starts_at) > now && (
    <div id="cancel" className="scroll-mt-20 space-y-3 text-sm">
      <div className="space-y-1">
        <h2 className="text-base font-semibold text-text">Change or cancel</h2>
        <p className="text-pretty text-muted">
          {cancel.kind === "can_cancel" && cancel.until === null
            ? pendingCancelText
            : cancel.kind === "can_cancel" && cancel.until
              ? `You can cancel in the app until ${formatManila(cancel.until, "EEE, MMM d, h a")}.`
              : cancel.kind === "too_late"
                ? `The in-app cancellation window closed on ${formatManila(cancel.cutoffAt, "EEE, MMM d, h a")}.`
                : cancel.kind === "no_cancellation"
                  ? "This venue doesn't allow cancellations, so confirmed bookings can't be cancelled in the app."
                  : "This booking can no longer be cancelled in the app."}
        </p>
        {venue.cancellation_policy_note && (
          <p className="whitespace-pre-line text-muted">
            <span className="font-medium text-text">Venue&apos;s policy:</span> {venue.cancellation_policy_note}
          </p>
        )}
      </div>
      {cancel.kind === "can_cancel" ? (
        <PlayerCancelForm
          id={booking.id}
          summary={`${when} at ${booking.court.name}`}
          sessionNote={sessionNote}
          label={status === "pending" ? "Cancel request" : "Cancel booking"}
        />
      ) : (
        callVenue
      )}
    </div>
  );

  return (
    <div className="space-y-5">
      <ScrollToHash />
      <div>
        <Link href={`/bookings${backTab}`} className="inline-flex min-h-11 items-center text-sm font-medium text-primary hover:underline">
          ← My bookings
        </Link>
        <h1 className="text-2xl font-bold">Your booking</h1>
      </div>
      <LiveBookings filter={`id=eq.${booking.id}`} />

      {isNew === "1" &&
        (status === "pending" ? (
          <Alert tone="success">Request sent.</Alert>
        ) : live && !ended ? (
          <Alert tone="success">You&apos;re booked. See you on the court!</Alert>
        ) : null)}
      <PaymentBanner value={payment} booking={booking} />
      {reviewed === "1" && myReview && <Alert tone="success">Thanks for your review! It&apos;s now on the venue&apos;s page.</Alert>}
      {cancelled === "failed" && live && (
        <Alert tone="error">Your booking was not cancelled: it can no longer be cancelled in the app.</Alert>
      )}
      {cancelled === "1" && status === "cancelled_by_player" && (
        <Alert tone="success">Booking cancelled. The hours are open for others again.</Alert>
      )}

      <Card className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-sm text-muted">{venue.name}</p>
            <h2 className="text-xl font-bold">{booking.court.name}</h2>
          </div>
          <Badge tone={badge.tone}>{badge.label}</Badge>
        </div>

        <p className="text-lg font-semibold">{when}</p>

        {status === "pending" && booking.respond_by && (
          <div className="rounded-xl bg-pending-soft p-4 text-sm text-pending">
            <p className="font-semibold">
              Waiting for the venue · <ResponseCountdown respondBy={booking.respond_by} audience="player" />
            </p>
            <p className="mt-1 text-pretty">
              The slot is held for you. We&apos;ll notify you of the venue&apos;s answer.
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
            {!moneySent(booking.payment_status) && <p className="mt-1">You don&apos;t need to pay for a cancelled booking.</p>}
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

        {status === "pending" && cancellation}

        <PriceBreakdown breakdown={booking.price_breakdown} total={booking.total_amount} hours={booking.hours} />

        {(!live || ended) &&
          (venueOpen ? (
            // The date only: the hour that was declined or closed isn't preselected again.
            <LinkButton
              href={`/venues/${venue.slug}/courts/${booking.court.id}${ended ? "" : `?date=${manilaDateString(booking.starts_at)}`}`}
              fullWidth
            >
              {live ? "Book again" : "Pick another time"}
            </LinkButton>
          ) : (
            <div className="space-y-2">
              <p className="text-sm text-muted">This venue isn&apos;t taking bookings right now.</p>
              <LinkButton href={`/search${ended ? "" : `?date=${manilaDateString(booking.starts_at)}`}`} fullWidth>
                Find another court
              </LinkButton>
            </div>
          ))}
      </Card>

      <PlayerPaymentCard booking={booking} now={now} />

      {live && !ended && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {venue.lat !== null && venue.lng !== null && (
            <LinkButton external href={directionsUrl(venue.lat, venue.lng)} target="_blank" rel="noreferrer" variant="secondary">
              <Icon name="navigate" className="h-4 w-4" />
              Directions
            </LinkButton>
          )}
          {/* A request can still be declined, so it isn't offered to calendars or teammates yet. */}
          {confirmed && (
            <>
              <LinkButton external href={calendarUrl} target="_blank" rel="noreferrer" variant="secondary" className="px-2">
                <Icon name="calendarDays" className="h-4 w-4" />
                Google
              </LinkButton>
              <LinkButton external href={`/bookings/${booking.id}/calendar`} variant="secondary">
                <Icon name="calendar" className="h-4 w-4" />
                Calendar file
              </LinkButton>
              <ShareBookingButton
                text={summary}
                url={venue.lat !== null && venue.lng !== null ? directionsUrl(venue.lat, venue.lng) : undefined}
              />
            </>
          )}
        </div>
      )}

      {openPlay ? (
        <Card id="host" className="scroll-mt-20 space-y-2">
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
          <Link href={`/open-play/${openPlay.id}`} className="inline-flex min-h-11 items-center text-sm font-semibold text-primary hover:underline">
            See who&apos;s going →
          </Link>
        </Card>
      ) : canHost ? (
        <Card id="host" className="scroll-mt-20 space-y-3">
          <div>
            <h2 className="font-semibold">Need more players?</h2>
            <p className="text-sm text-muted">
              Open this booking as Open Play. Others can join until it starts and pay their share to you.
            </p>
          </div>
          {profile.is_suspended ? (
            <Alert tone="warning">Your account is suspended, so you can&apos;t host Open Play right now.</Alert>
          ) : (
            <HostOpenPlayForm
              bookingId={booking.id}
              total={Number(booking.total_amount)}
              suggestedTitle={suggestedTitle(booking.starts_at)}
              defaultOpen={host === "1"}
            />
          )}
        </Card>
      ) : status === "pending" && new Date(booking.starts_at) > now ? (
        <p className="text-sm text-muted">Need more players? You can open this booking as Open Play once the venue confirms it.</p>
      ) : null}

      {status !== "pending" && cancellation && <Card>{cancellation}</Card>}

      {review === "can_review" && (
        <Card id="review" className="scroll-mt-20 space-y-3">
          <div>
            <h2 className="text-balance font-semibold">How was {venue.name}?</h2>
            <p className="text-sm text-muted">Your review helps other players pick a court.</p>
          </div>
          {/* Paying comes first: while money is outstanding the form waits behind a button. */}
          {!booking.is_no_show && (booking.payment_status === "unpaid" || booking.payment_status === "proof_submitted") ? (
            <EditReview label="Rate this venue" venueId={venue.id} venueName={venue.name} returnTo={`/bookings/${booking.id}`} />
          ) : (
            <ReviewForm venueId={venue.id} venueName={venue.name} returnTo={`/bookings/${booking.id}`} />
          )}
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
          <EditReview
            venueId={venue.id}
            venueName={venue.name}
            returnTo={`/bookings/${booking.id}`}
            existing={{ rating: myReview.rating, comment: myReview.comment }}
          />
          {myReview.is_hidden && (
            <p className="text-xs text-muted">An admin hid this review, so it isn&apos;t shown on the venue page.</p>
          )}
        </Card>
      )}

      <Card className="space-y-3">
        <h2 className="font-semibold">Venue</h2>
        <div className="text-sm">
          {venueOpen ? (
            <Link href={`/venues/${venue.slug}`} className="inline-flex min-h-11 items-center font-medium text-primary hover:underline">
              {venue.name}
            </Link>
          ) : (
            <p className="font-medium">{venue.name}</p>
          )}
          <p className="text-muted">
            {[venue.address, venue.barangay].filter(Boolean).join(", ")}
          </p>
          {venue.contact_number && (
            <p className="mt-1">
              Contact:{" "}
              <a href={`tel:${venue.contact_number}`} className="inline-flex min-h-11 items-center font-medium text-primary hover:underline">
                {formatPhMobile(venue.contact_number)}
              </a>
            </p>
          )}
        </div>
      </Card>

      <ReportProblemButton
        className="inline-flex min-h-11 cursor-pointer items-center text-sm font-medium text-primary hover:underline"
        message={`About booking ${booking.id.slice(0, 8).toUpperCase()} (${summary}): `}
      >
        Problem with this booking?
      </ReportProblemButton>

      <p className="text-xs text-muted">
        Booked {formatManila(booking.created_at, "MMM d, yyyy, h:mm a")} · Ref {booking.id.slice(0, 8).toUpperCase()}
      </p>
    </div>
  );
}

export default function BookingPage(props: Props) {
  return (
    <div className="mx-auto max-w-2xl">
      <Suspense fallback={<PageSkeleton label="Loading your booking" />}>
        <BookingDetail {...props} />
      </Suspense>
    </div>
  );
}
