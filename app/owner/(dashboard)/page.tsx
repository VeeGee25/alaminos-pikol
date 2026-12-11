import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/auth/RoleGate";
import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { buttonClasses } from "@/components/ui/Button";
import { Icon } from "@/components/layout/Icon";
import { VenueStatusBadge } from "@/components/owner/VenueStatusBadge";
import { requireRole } from "@/lib/auth/guards";
import { getOwnerVenues } from "@/lib/venues/queries";
import { getOwnerBookings, getOwnerToday } from "@/lib/bookings/queries";
import { getOwnerPaymentSummary } from "@/lib/payments/queries";
import { countUnreplied, getOwnerReviews } from "@/lib/reviews/queries";
import { Stars } from "@/components/reviews/ReviewBits";
import { formatManila } from "@/lib/time";
import { LiveBookings } from "@/components/booking/LiveBookings";
import { OwnerPushPrompt } from "@/components/notifications/PushControls";
import { OwnerBookingCard } from "@/components/booking/OwnerBookingCard";
import { BookingStatusBadge, DecidedBanner } from "@/components/booking/BookingBits";
import { bookingTimeLabel, effectiveStatus } from "@/lib/bookings/status";

export const metadata: Metadata = { title: "Owner dashboard" };

async function OwnerDashboardPageContent({ searchParams }: PageProps<"/owner">) {
  const { userId, profile } = await requireRole("owner", "/owner");
  const { decided } = await searchParams;
  const [venues, requests, today, payments, recentReviews, unreplied] = await Promise.all([
    getOwnerVenues(userId),
    getOwnerBookings(userId, "requests"),
    getOwnerToday(userId),
    getOwnerPaymentSummary(userId),
    getOwnerReviews(userId, "all", 3),
    countUnreplied(userId),
  ]);
  const now = new Date();
  const live = venues.filter((v) => v.is_published && !v.is_suspended).length;
  const courts = venues.reduce((n, v) => n + v.active_court_count, 0);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Hi{profile.full_name ? `, ${profile.full_name.split(" ")[0]}` : ""}</h1>
        <p className="mt-1 text-sm text-muted">
          Booking requests show up here live. Keep this page open to hear a chime when one arrives.
        </p>
      </div>

      <OwnerPushPrompt />

      <LiveBookings alertOnRequest />
      <DecidedBanner value={decided} />

      <section aria-labelledby="requests-heading" className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 id="requests-heading" className="text-lg font-semibold">
            Booking requests {requests.length > 0 && <span className="text-pending">({requests.length})</span>}
          </h2>
          <Link href="/owner/bookings?tab=upcoming" className="text-sm font-medium text-primary hover:underline">
            All bookings →
          </Link>
        </div>
        {requests.length === 0 ? (
          <Card className="p-4 text-sm text-muted">
            No requests waiting. You have 5 minutes to accept or reject each new one; after that it&apos;s accepted
            automatically.
          </Card>
        ) : (
          <ul className="space-y-3">
            {requests.map((b) => (
              <li key={b.id}>
                <OwnerBookingCard booking={b} now={now} returnTo="/owner" />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="today-heading" className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 id="today-heading" className="text-lg font-semibold">
            Today
          </h2>
          <Link href="/owner/calendar" className="text-sm font-medium text-primary hover:underline">
            Calendar →
          </Link>
        </div>
        {today.length === 0 ? (
          <Card className="p-4 text-sm text-muted">No bookings today.</Card>
        ) : (
          <ul className="divide-y divide-border rounded-card border border-border bg-surface">
            {today.map((b) => (
              <li key={b.id}>
                <Link
                  href={`/owner/bookings/${b.id}`}
                  className="flex flex-wrap items-center justify-between gap-2 p-4 hover:bg-primary-light/40"
                >
                  <span className="min-w-0">
                    <span className="block font-medium">{bookingTimeLabel(b.starts_at, b.ends_at)}</span>
                    <span className="block text-sm text-muted">
                      {b.court.venue.name} · {b.court.name} · {b.player?.full_name ?? "Player"}
                    </span>
                  </span>
                  <BookingStatusBadge status={effectiveStatus(b.status, b.respond_by, now)} audience="owner" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="payments-heading" className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 id="payments-heading" className="text-lg font-semibold">
            Payments
          </h2>
          <Link href="/owner/payments" className="text-sm font-medium text-primary hover:underline">
            All payments →
          </Link>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Link
            href="/owner/payments"
            className={`rounded-card border bg-surface p-4 hover:border-primary ${payments.review > 0 ? "border-openplay/50" : "border-border"}`}
          >
            <p className="text-2xl font-bold">{payments.review}</p>
            <p className="text-sm text-muted">
              {payments.review === 1 ? "GCash proof to review" : "GCash proofs to review"}
            </p>
          </Link>
          <Link
            href="/owner/payments?tab=unpaid"
            className="rounded-card border border-border bg-surface p-4 hover:border-primary"
          >
            <p className="text-2xl font-bold">{payments.unpaid}</p>
            <p className="text-sm text-muted">{payments.unpaid === 1 ? "Unpaid past booking" : "Unpaid past bookings"}</p>
          </Link>
        </div>
      </section>

      <dl className="grid grid-cols-3 gap-3">
        {[
          { label: "Venues", value: venues.length },
          { label: "Live venues", value: live },
          { label: "Active courts", value: courts },
        ].map((s) => (
          <Card key={s.label} className="p-4">
            <dt className="text-xs font-medium text-muted">{s.label}</dt>
            <dd className="mt-1 text-2xl font-bold">{s.value}</dd>
          </Card>
        ))}
      </dl>

      {venues.length === 0 ? (
        <Card className="space-y-3 text-center">
          <Icon name="store" className="mx-auto h-10 w-10 text-primary" />
          <p className="font-semibold">Add your first venue</p>
          <p className="text-sm text-muted">
            Start with the name and address. Then add courts, opening hours, rates and payment details, and publish
            when you&apos;re ready.
          </p>
          <Link href="/owner/venues/new" className={buttonClasses({ className: "mx-auto" })}>
            Add a venue
          </Link>
        </Card>
      ) : (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Your venues</h2>
            <Link href="/owner/venues/new" className={buttonClasses({ variant: "secondary" })}>
              Add venue
            </Link>
          </div>
          <ul className="space-y-2">
            {venues.map((v) => (
              <li key={v.id}>
                <Link
                  href={`/owner/venues/${v.id}`}
                  className="flex items-center justify-between gap-3 rounded-card border border-border bg-surface p-4 hover:border-primary"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{v.name}</p>
                    <p className="text-sm text-muted">
                      {v.barangay} · {v.active_court_count}/{v.court_count} courts active
                    </p>
                  </div>
                  <VenueStatusBadge published={v.is_published} suspended={v.is_suspended} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="reviews-heading" className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 id="reviews-heading" className="text-lg font-semibold">
            Recent reviews {unreplied > 0 && <span className="text-pending">({unreplied} to reply)</span>}
          </h2>
          <Link href={unreplied > 0 ? "/owner/reviews" : "/owner/reviews?tab=all"} className="text-sm font-medium text-primary hover:underline">
            All reviews →
          </Link>
        </div>
        {recentReviews.length === 0 ? (
          <Card className="p-4 text-sm text-muted">No reviews yet. Players can rate your venue after they play.</Card>
        ) : (
          <ul className="space-y-2">
            {recentReviews.map((r) => (
              <li key={r.id}>
                <Link
                  href={`/owner/reviews?tab=all#review-${r.id}`}
                  className="block rounded-card border border-border bg-surface p-4 hover:border-primary"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="flex items-center gap-2">
                      <Stars rating={r.rating} />
                      <span className="text-sm font-semibold">{r.author?.full_name ?? "A player"}</span>
                    </span>
                    <span className="text-xs text-muted">
                      {r.venue.name} · {formatManila(r.created_at, "MMM d")}
                      {!r.owner_reply && !r.is_hidden && <span className="ml-2 font-semibold text-pending">Needs reply</span>}
                    </span>
                  </div>
                  {r.comment && <p className="mt-1 line-clamp-2 text-sm text-muted">{r.comment}</p>}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

export default function OwnerDashboardPage(props: PageProps<"/owner">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <OwnerDashboardPageContent {...props} />
    </Suspense>
  );
}
