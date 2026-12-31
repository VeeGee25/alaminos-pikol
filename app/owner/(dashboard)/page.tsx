import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/auth/RoleGate";
import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { LinkButton } from "@/components/ui/Button";
import { BookingTrend } from "@/components/dashboard/BookingTrend";
import { MoreLink, PanelHeader, QuickActions, WeekToggle } from "@/components/dashboard/DashboardBits";
import { VenueStatusBadge } from "@/components/owner/VenueStatusBadge";
import { requireRole } from "@/lib/auth/guards";
import { getOwnerVenues } from "@/lib/venues/queries";
import { getOwnerBookings, getOwnerToday, getOwnerWeekCounts } from "@/lib/bookings/queries";
import { getOwnerPaymentSummary, getPlayerRecords } from "@/lib/payments/queries";
import { countUnreplied, getOwnerReviews } from "@/lib/reviews/queries";
import { Stars } from "@/components/reviews/ReviewBits";
import { addDaysToDateString, formatManila, startOfManilaWeek } from "@/lib/time";
import { LiveBookings } from "@/components/booking/LiveBookings";
import { OwnerPushPrompt } from "@/components/notifications/PushControls";
import { OwnerBookingCard } from "@/components/booking/OwnerBookingCard";
import { OwnerDecidedBanner } from "@/components/booking/OwnerDecidedBanner";
import { TestSoundButton } from "@/components/booking/TestSoundButton";
import { BookingStatusBadge } from "@/components/booking/BookingBits";
import { bookingTimeLabel, effectiveStatus } from "@/lib/bookings/status";
import { PageHeader } from "@/components/owner/PageHeader";
import { SheetSyncGuide } from "@/components/dashboard/SheetSyncGuide";
import { serviceAccount } from "@/lib/sheets/google";
import { cn } from "@/lib/cn";

export const metadata: Metadata = { title: "Owner dashboard" };

async function OwnerDashboardPageContent({ searchParams }: PageProps<"/owner">) {
  const { userId, profile } = await requireRole("owner", "/owner");
  const { decided, booking, week } = await searchParams;
  const lastWeek = week === "last";
  const monday = startOfManilaWeek(new Date());
  const [venues, requests, today, payments, recentReviews, unreplied, thisCounts, lastCounts] = await Promise.all([
    getOwnerVenues(userId),
    getOwnerBookings(userId, "requests"),
    getOwnerToday(userId),
    getOwnerPaymentSummary(userId),
    getOwnerReviews(userId, "all", 3),
    countUnreplied(userId),
    getOwnerWeekCounts(userId, monday),
    getOwnerWeekCounts(userId, addDaysToDateString(monday, -7)),
  ]);
  const sheetAccount = serviceAccount();
  const now = new Date();
  const live = venues.filter((v) => v.is_published && !v.is_suspended).length;
  const courts = venues.reduce((n, v) => n + v.active_court_count, 0);

  const records = await getPlayerRecords(requests.map((r) => r.booked_by));
  // Until something is live or booked, the counts and charts are all zero.
  const settingUp = live === 0 && requests.length === 0 && today.length === 0 && thisCounts.every((n) => n === 0) && lastCounts.every((n) => n === 0);
  const tiles = [
    { href: "/owner/calendar", label: "Bookings today", value: today.length },
    { href: "/owner/payments", label: "Proofs to review", value: payments.review, attention: payments.review > 0 },
    { href: "/owner/payments?tab=unpaid", label: "Unpaid past", value: payments.unpaid },
    { href: "/owner/venues", label: "Courts open", value: courts },
  ];

  return (
    <div className="space-y-5">
      <PageHeader title="Dashboard" description={`Hi${profile.full_name ? `, ${profile.full_name.split(" ")[0]}` : ""}.`} />

      <LiveBookings />
      <OwnerDecidedBanner value={decided} booking={booking} />

      {requests.length > 0 ? (
        <section aria-labelledby="requests-heading">
          <Card>
            <PanelHeader
              id="requests-heading"
              icon="bell"
              title={
                <>
                  Booking requests <span className="text-pending">({requests.length})</span>
                </>
              }
            >
              <TestSoundButton />
            </PanelHeader>
            <ul className="space-y-3">
              {requests.map((b) => (
                <li key={b.id}>
                  <OwnerBookingCard booking={b} now={now} returnTo="/owner" record={records[b.booked_by]} />
                </li>
              ))}
            </ul>
          </Card>
        </section>
      ) : (
        !settingUp && (
          <div className="flex flex-wrap items-center justify-between gap-x-4 rounded-card border border-border bg-surface px-4 py-2 text-sm">
            <p className="py-2 text-muted">
              No requests waiting. New ones show here; after 5 minutes they&apos;re accepted automatically.
            </p>
            <TestSoundButton />
          </div>
        )
      )}

      <OwnerPushPrompt />

      {settingUp ? (
        <Card className="space-y-4">
          <PanelHeader title={venues.length === 0 ? "Add your first venue" : "Finish setting up"} icon="store" />
          <ol className="list-decimal space-y-1 pl-5 text-sm">
            <li>Add the venue&apos;s name and address.</li>
            <li>Add courts, opening hours and rates.</li>
            <li>Add your payment details.</li>
            <li>Pin it on the map and publish.</li>
          </ol>
          <LinkButton href={venues.length === 0 ? "/owner/venues/new" : `/owner/venues/${venues[0].id}`}>
            {venues.length === 0 ? "Add a venue" : "Continue setup"}
          </LinkButton>
        </Card>
      ) : (
        <>
          <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {tiles.map((t) => (
              <li key={t.href}>
                <Link
                  href={t.href}
                  className={cn(
                    "block h-full rounded-card border p-4 hover:border-primary",
                    t.attention ? "border-pending/30 bg-pending-soft" : "border-border bg-surface",
                  )}
                >
                  <span className="block text-2xl font-bold tabular-nums">{t.value}</span>
                  <span className="block text-sm text-muted">{t.label}</span>
                </Link>
              </li>
            ))}
          </ul>

          <QuickActions
            actions={[
              { href: "/owner/closures", label: "Close a court", icon: "x" },
              { href: "/owner/calendar", label: "Calendar", icon: "clock" },
              { href: "/owner/open-play", label: "Open Play", icon: "users" },
            ]}
          />

      <div className="grid gap-4 xl:grid-cols-[6fr_7fr]">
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
                          {r.source === "walk_in" ? "■ Walk-in" : "■ Google Sheets"}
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

        <Card>
          <PanelHeader title="Booking Trend" icon="chart">
            <WeekToggle base="/owner" last={lastWeek} />
          </PanelHeader>
          <BookingTrend values={lastWeek ? lastCounts : thisCounts} />
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-[7fr_6fr]">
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
        </>
      )}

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
