import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/auth/RoleGate";
import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { LinkButton } from "@/components/ui/Button";
import { BookingTrend } from "@/components/dashboard/BookingTrend";
import { MoreLink, PanelHeader, QuickActions, Stat, WeekToggle } from "@/components/dashboard/DashboardBits";
import { Icon } from "@/components/layout/Icon";
import { VenueStatusBadge } from "@/components/owner/VenueStatusBadge";
import { requireRole } from "@/lib/auth/guards";
import { getOwnerVenues } from "@/lib/venues/queries";
import { getOwnerBookings, getOwnerToday, getOwnerTotalBookings, getOwnerWeekCounts } from "@/lib/bookings/queries";
import { getOwnerPaymentSummary } from "@/lib/payments/queries";
import { countUnreplied, getOwnerReviews } from "@/lib/reviews/queries";
import { Stars } from "@/components/reviews/ReviewBits";
import { addDaysToDateString, formatManila, startOfManilaWeek } from "@/lib/time";
import { LiveBookings } from "@/components/booking/LiveBookings";
import { OwnerPushPrompt } from "@/components/notifications/PushControls";
import { OwnerBookingCard } from "@/components/booking/OwnerBookingCard";
import { BookingStatusBadge, DecidedBanner } from "@/components/booking/BookingBits";
import { bookingTimeLabel, effectiveStatus } from "@/lib/bookings/status";
import { PageHeader } from "@/components/owner/PageHeader";
import { SheetSyncGuide } from "@/components/dashboard/SheetSyncGuide";
import { serviceAccount } from "@/lib/sheets/google";

export const metadata: Metadata = { title: "Owner dashboard" };

async function OwnerDashboardPageContent({ searchParams }: PageProps<"/owner">) {
  const { userId, profile } = await requireRole("owner", "/owner");
  const { decided, week } = await searchParams;
  const lastWeek = week === "last";
  const monday = startOfManilaWeek(new Date());
  const [venues, requests, today, payments, recentReviews, unreplied, thisCounts, lastCounts, totalBookings] = await Promise.all([
    getOwnerVenues(userId),
    getOwnerBookings(userId, "requests"),
    getOwnerToday(userId),
    getOwnerPaymentSummary(userId),
    getOwnerReviews(userId, "all", 3),
    countUnreplied(userId),
    getOwnerWeekCounts(userId, monday),
    getOwnerWeekCounts(userId, addDaysToDateString(monday, -7)),
    getOwnerTotalBookings(userId),
  ]);
  const sheetAccount = serviceAccount();
  const now = new Date();
  const live = venues.filter((v) => v.is_published && !v.is_suspended).length;
  const courts = venues.reduce((n, v) => n + v.active_court_count, 0);
  const sum = (v: number[]) => v.reduce((a, b) => a + b, 0);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Dashboard"
        description={`Hi${profile.full_name ? `, ${profile.full_name.split(" ")[0]}` : ""}. Booking requests show up here live. Keep this page open to hear a chime when one arrives.`}
      />

      <OwnerPushPrompt />

      <LiveBookings alertOnRequest />
      <DecidedBanner value={decided} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <Stat
          href="/owner/bookings"
          icon="bell"
          label="Booking Requests"
          value={requests.length}
          note={requests.length ? "Needs attention" : "Nothing waiting"}
          noteClassName={requests.length ? "text-pending" : "text-muted"}
          attention={requests.length > 0}
        />
        <Stat
          href="/owner/calendar"
          icon="calendar"
          label="Bookings Today"
          value={today.length}
          note={`${sum(thisCounts)} this week`}
        />
        <Stat
          href="/owner/bookings?tab=upcoming"
          icon="chart"
          label="Total Bookings"
          value={totalBookings}
          note="All time"
        />
        <Stat
          href="/owner/payments"
          icon="wallet"
          label="Proofs to Review"
          value={payments.review}
          note={payments.review ? "GCash proofs waiting" : "No GCash proofs waiting"}
          noteClassName={payments.review ? "text-pending" : "text-muted"}
        />
        <Stat
          href="/owner/venues"
          icon="court"
          label="Active Courts"
          value={courts}
          note={`${live} of ${venues.length} ${venues.length === 1 ? "venue" : "venues"} live`}
        />
      </div>

      <section aria-labelledby="requests-heading">
        <Card>
          <PanelHeader
            id="requests-heading"
            icon="bell"
            title={
              <>
                Booking requests {requests.length > 0 && <span className="text-pending">({requests.length})</span>}
              </>
            }
          >
            <MoreLink href="/owner/bookings?tab=upcoming">All bookings</MoreLink>
          </PanelHeader>
          {requests.length === 0 ? (
            <p className="text-sm text-muted">
              No requests waiting. You have 5 minutes to accept or reject each new one; after that it&apos;s accepted
              automatically.
            </p>
          ) : (
            <ul className="space-y-3">
              {requests.map((b) => (
                <li key={b.id}>
                  <OwnerBookingCard booking={b} now={now} returnTo="/owner" />
                </li>
              ))}
            </ul>
          )}
        </Card>
      </section>

      <div className="grid gap-4 xl:grid-cols-[7fr_6fr]">
        <Card>
          <PanelHeader title="Booking Trend" icon="chart">
            <WeekToggle base="/owner" last={lastWeek} />
          </PanelHeader>
          <BookingTrend values={lastWeek ? lastCounts : thisCounts} />
        </Card>

        <section aria-labelledby="today-heading">
          <Card className="h-full">
            <PanelHeader id="today-heading" title="Today" icon="clock">
              <MoreLink href="/owner/calendar">Calendar</MoreLink>
            </PanelHeader>
            {today.length === 0 ? (
              <p className="text-sm text-muted">No bookings today.</p>
            ) : (
              <ul className="max-h-64 divide-y divide-border overflow-y-auto">
                {today.map((item) => {
                  const rowClass = "flex flex-wrap items-center justify-between gap-2 rounded-lg px-2 py-3";
                  if (item.source === "sheet") {
                    const r = item.reservation;
                    return (
                      <li key={item.id} className={rowClass}>
                        <span className="min-w-0">
                          <span className="block font-medium">{bookingTimeLabel(r.starts_at, r.ends_at)}</span>
                          <span className="block text-sm text-muted">
                            {r.court.venue.name} · {r.court.name} · {r.name}
                          </span>
                        </span>
                        <span className="rounded-full bg-booked-soft px-2.5 py-1 text-xs font-semibold text-booked">
                          ■ Google Sheets
                        </span>
                      </li>
                    );
                  }
                  const b = item.booking;
                  return (
                    <li key={item.id}>
                      <Link href={`/owner/bookings/${b.id}`} className={`${rowClass} hover:bg-primary-light/40`}>
                        <span className="min-w-0">
                          <span className="block font-medium">{bookingTimeLabel(b.starts_at, b.ends_at)}</span>
                          <span className="block text-sm text-muted">
                            {b.court.venue.name} · {b.court.name} · {b.player?.full_name ?? "Player"}
                          </span>
                        </span>
                        <BookingStatusBadge status={effectiveStatus(b.status, b.respond_by, now)} audience="owner" />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </section>
      </div>

      <div className="grid gap-4 xl:grid-cols-[7fr_6fr]">
        <section aria-labelledby="payments-heading">
          <Card className="h-full">
            <PanelHeader id="payments-heading" title="Payments" icon="wallet">
              <MoreLink href="/owner/payments">All payments</MoreLink>
            </PanelHeader>
            <div className="grid gap-3 sm:grid-cols-2">
              <Link href="/owner/payments" className="rounded-xl bg-primary-light/50 p-4 hover:bg-primary-light">
                <p className="text-3xl font-bold tabular-nums">{payments.review}</p>
                <p className="text-sm text-muted">
                  {payments.review === 1 ? "GCash proof to review" : "GCash proofs to review"}
                </p>
              </Link>
              <Link
                href="/owner/payments?tab=unpaid"
                className="rounded-xl bg-primary-light/50 p-4 hover:bg-primary-light"
              >
                <p className="text-3xl font-bold tabular-nums">{payments.unpaid}</p>
                <p className="text-sm text-muted">
                  {payments.unpaid === 1 ? "Unpaid past booking" : "Unpaid past bookings"}
                </p>
              </Link>
            </div>
          </Card>
        </section>

        <Card>
          <PanelHeader title="Quick Actions" icon="bolt" />
          <QuickActions
            actions={[
              { href: "/owner/venues/new", label: "Add Venue", icon: "plus" },
              { href: "/owner/closures", label: "Close a Court", icon: "x" },
              { href: "/owner/open-play", label: "Open Play", icon: "users" },
            ]}
          />
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-[7fr_6fr]">
        {venues.length === 0 ? (
          <Card className="space-y-3 text-center">
            <Icon name="store" className="mx-auto h-10 w-10 text-primary" />
            <p className="font-semibold">Add your first venue</p>
            <p className="text-sm text-muted">
              Start with the name and address. Then add courts, opening hours, rates and payment details, and publish
              when you&apos;re ready.
            </p>
            <LinkButton href="/owner/venues/new" className="mx-auto">
              Add a venue
            </LinkButton>
          </Card>
        ) : (
          <Card>
            <PanelHeader title="Your venues" icon="store">
              <MoreLink href="/owner/venues">All venues</MoreLink>
            </PanelHeader>
            <ul className="divide-y divide-border">
              {venues.map((v) => (
                <li key={v.id}>
                  <Link
                    href={`/owner/venues/${v.id}`}
                    className="flex items-center justify-between gap-3 rounded-lg px-2 py-3 hover:bg-primary-light/40"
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
          </Card>
        )}

        <section aria-labelledby="reviews-heading">
          <Card className="h-full">
            <PanelHeader
              id="reviews-heading"
              icon="star"
              title={
                <>
                  Recent reviews {unreplied > 0 && <span className="text-pending">({unreplied} to reply)</span>}
                </>
              }
            >
              <MoreLink href={unreplied > 0 ? "/owner/reviews" : "/owner/reviews?tab=all"}>All reviews</MoreLink>
            </PanelHeader>
            {recentReviews.length === 0 ? (
              <p className="text-sm text-muted">No reviews yet. Players can rate your venue after they play.</p>
            ) : (
              <ul className="divide-y divide-border">
                {recentReviews.map((r) => (
                  <li key={r.id}>
                    <Link
                      href={`/owner/reviews?tab=all#review-${r.id}`}
                      className="block rounded-lg px-2 py-3 hover:bg-primary-light/40"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="flex items-center gap-2">
                          <Stars rating={r.rating} />
                          <span className="text-sm font-semibold">{r.author?.full_name ?? "A player"}</span>
                        </span>
                        <span className="text-xs text-muted">
                          {r.venue.name} · {formatManila(r.created_at, "MMM d")}
                          {!r.owner_reply && !r.is_hidden && (
                            <span className="ml-2 font-semibold text-pending">Needs reply</span>
                          )}
                        </span>
                      </div>
                      {r.comment && <p className="mt-1 line-clamp-2 text-sm text-muted">{r.comment}</p>}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </section>
      </div>

      {sheetAccount && <SheetSyncGuide audience="owner" serviceEmail={sheetAccount.client_email} />}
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
