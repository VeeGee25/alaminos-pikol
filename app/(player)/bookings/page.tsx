import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/auth/RoleGate";
import { LinkTabs } from "@/components/booking/BookingBits";
import { LiveBookings } from "@/components/booking/LiveBookings";
import { ResponseCountdown } from "@/components/booking/ResponseCountdown";
import { OpenPlayStateBadge } from "@/components/open-play/OpenPlayBits";
import { Badge } from "@/components/ui/Badge";
import { LinkButton } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { requireUser } from "@/lib/auth/guards";
import { getBookingsToPay, getMyBookings, venueIsOpen, type PlayerBooking, type PlayerTab } from "@/lib/bookings/queries";
import { effectiveStatus, hoursLabel, playerPaymentStep, playerStatus, playerTimeLabel } from "@/lib/bookings/status";
import { canHostOpenPlay, type OpenPlayState } from "@/lib/open-play/display";
import { getJoinedSessions, type OpenPlayDetail } from "@/lib/open-play/queries";
import { reviewEligibility } from "@/lib/reviews/display";
import { getMyReviewForVenue } from "@/lib/reviews/queries";
import { peso } from "@/lib/schedule";

export const metadata: Metadata = { title: "My bookings" };

const TABS: Array<{ id: PlayerTab; label: string; empty: string; hint: string }> = [
  { id: "upcoming", label: "Upcoming", empty: "No upcoming bookings.", hint: "Pick a venue, choose your hours, and book in a few taps." },
  { id: "past", label: "Past", empty: "No past bookings yet.", hint: "Games you've played show up here, ready to book again." },
  { id: "cancelled", label: "Cancelled", empty: "No cancelled or declined bookings.", hint: "Anything cancelled or declined is kept here." },
];

const SESSION_STATES: Record<PlayerTab, OpenPlayState[]> = {
  upcoming: ["open", "full", "closed", "started"],
  past: ["completed"],
  cancelled: ["cancelled"],
};

const cardClass = "block rounded-card border border-border bg-surface p-4 transition-colors hover:border-primary";

/** The same weekday and time as a finished booking, next time it comes around. */
function nextSameSlot(startsAt: string, now: Date): string {
  const week = 7 * 86_400_000;
  const start = Date.parse(startsAt);
  return new Date(start + Math.max(1, Math.ceil((now.getTime() - start) / week)) * week).toISOString();
}

function BookingItem({ booking: b, now, canReview }: { booking: PlayerBooking; now: Date; canReview?: boolean }) {
  const status = effectiveStatus(b.status, b.respond_by, now);
  const badge = playerStatus(status, b.starts_at, b.ends_at, b.is_no_show, now);
  const venue = b.court.venue;
  const rebook = new Date(b.ends_at) <= now && venueIsOpen(venue);
  const canHost = canHostOpenPlay(status, b.starts_at, b.is_open_play, now);
  return (
    <li className="space-y-2">
      <Link href={`/bookings/${b.id}`} className={cardClass}>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <p className="text-lg font-semibold">{playerTimeLabel(b.starts_at, b.ends_at, now)}</p>
          <span className="flex flex-wrap gap-1">
            {playerPaymentStep(status, b.payment_method, b.payment_status, b.starts_at, now) === "send_proof" && (
              <Badge tone="warning">Payment due</Badge>
            )}
            {b.payment_status === "paid" && <Badge tone="success">Paid</Badge>}
            <Badge tone={badge.tone}>{badge.label}</Badge>
          </span>
        </div>
        <p className="mt-1 truncate text-sm font-medium">{venue.name}</p>
        <p className="text-sm text-muted">
          {b.court.name} · {hoursLabel(b.hours)} · {peso(b.total_amount)}
        </p>
        {status === "pending" && b.respond_by && (
          <p className="mt-1 text-sm">
            <ResponseCountdown respondBy={b.respond_by} audience="player" />
          </p>
        )}
      </Link>
      {(rebook || canReview || canHost) && (
        <div className="flex flex-wrap gap-2">
          {canHost && (
            <LinkButton href={`/bookings/${b.id}#host`} variant="ghost">
              Host Open Play
            </LinkButton>
          )}
          {rebook && (
            <LinkButton
              href={`/venues/${venue.slug}/courts/${b.court.id}?start=${encodeURIComponent(nextSameSlot(b.starts_at, now))}&hours=${b.hours}`}
              variant="secondary"
            >
              Book this court again
            </LinkButton>
          )}
          {canReview && (
            <LinkButton href={`/bookings/${b.id}#review`} variant="ghost">
              Rate your game
            </LinkButton>
          )}
        </div>
      )}
    </li>
  );
}

function SessionItem({ session: s, now }: { session: OpenPlayDetail; now: Date }) {
  return (
    <li>
      <Link href={`/open-play/${s.id}`} className={cardClass}>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <p className="text-lg font-semibold">{playerTimeLabel(s.starts_at, s.ends_at, now)}</p>
          <span className="flex flex-wrap gap-1">
            <Badge tone="accent">Open Play</Badge>
            <OpenPlayStateBadge state={s.state as OpenPlayState} />
          </span>
        </div>
        <p className="mt-1 truncate text-sm font-medium">{s.venue_name}</p>
        <p className="text-sm text-muted">
          {s.court_name} · {s.title}
        </p>
      </Link>
    </li>
  );
}

/** Venues (by booking id) still waiting for this player's review. */
async function reviewable(bookings: PlayerBooking[], userId: string, now: Date): Promise<Set<string>> {
  // Newest first, so each venue's latest finished game carries the prompt.
  const latest = new Map<string, PlayerBooking>();
  for (const b of bookings) {
    const eligible = reviewEligibility(
      {
        status: effectiveStatus(b.status, b.respond_by, now),
        endsAt: b.ends_at,
        isNoShow: b.is_no_show,
        paymentStatus: b.payment_status,
        hasReview: false,
      },
      now,
    );
    if (eligible === "can_review" && !latest.has(b.court.venue.id)) latest.set(b.court.venue.id, b);
  }
  const open = await Promise.all(
    [...latest].map(async ([venueId, b]) => ((await getMyReviewForVenue(venueId, userId)) ? null : b.id)),
  );
  return new Set(open.filter((id): id is string => !!id));
}

async function BookingsContent({ searchParams }: PageProps<"/bookings">) {
  const { userId } = await requireUser("/bookings");
  const { tab: raw } = await searchParams;
  const tab = TABS.find((t) => t.id === raw) ?? TABS[0];
  const [bookings, sessions, toPay] = await Promise.all([
    getMyBookings(userId, tab.id),
    getJoinedSessions(userId),
    getBookingsToPay(userId),
  ]);
  const now = new Date();
  const canReview = tab.id === "past" ? await reviewable(bookings, userId, now) : new Set<string>();

  const direction = tab.id === "upcoming" ? 1 : -1;
  const items = [
    ...bookings.map((booking) => ({ at: booking.starts_at, booking, session: null })),
    ...sessions
      .filter((s) => SESSION_STATES[tab.id].includes(s.state as OpenPlayState))
      .map((session) => ({ at: session.starts_at, booking: null, session })),
  ].sort((a, b) => direction * (Date.parse(a.at) - Date.parse(b.at)));

  return (
    <div className="space-y-4">
      <LiveBookings filter={`booked_by=eq.${userId}`} />

      {toPay.length > 0 && (
        <section aria-labelledby="to-pay" className="space-y-3">
          <h2 id="to-pay" className="font-semibold">
            To pay ({toPay.length})
          </h2>
          <ul className="space-y-3">
            {toPay.map((b) => (
              <li key={b.id}>
                <Link href={`/bookings/${b.id}`} className="block rounded-card border border-pending/40 bg-pending-soft p-4 hover:border-pending">
                  <p className="font-semibold">
                    {peso(b.total_amount)} · {b.court.venue.name}
                  </p>
                  <p className="text-sm">{playerTimeLabel(b.starts_at, b.ends_at, now)}</p>
                  <p className="text-sm font-semibold text-pending">
                    {b.payment_method === "gcash_qr" ? "Send your GCash proof" : "Pay the venue in cash"}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <LinkTabs
        label="Booking lists"
        items={TABS.map((t) => ({ href: t.id === "upcoming" ? "/bookings" : `/bookings?tab=${t.id}`, label: t.label, active: t.id === tab.id }))}
      />

      {items.length === 0 ? (
        <Card className="space-y-3 text-center">
          <p className="font-medium">{tab.empty}</p>
          <p className="text-sm text-muted">{tab.hint}</p>
          <LinkButton href="/venues" variant={tab.id === "upcoming" ? "primary" : "secondary"} className="mx-auto">
            Find a court
          </LinkButton>
        </Card>
      ) : (
        <ul className="space-y-3">
          {items.map((item) =>
            item.booking ? (
              <BookingItem key={item.booking.id} booking={item.booking} now={now} canReview={canReview.has(item.booking.id)} />
            ) : (
              <SessionItem key={item.session.id} session={item.session} now={now} />
            ),
          )}
        </ul>
      )}
      {bookings.length === 100 && <p className="text-center text-xs text-muted">Showing your latest 100 bookings.</p>}
    </div>
  );
}

export default function BookingsPage(props: PageProps<"/bookings">) {
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="text-2xl font-bold">My bookings</h1>
      <Suspense fallback={<PageSkeleton title={false} label="Loading your bookings" />}>
        <BookingsContent {...props} />
      </Suspense>
    </div>
  );
}
