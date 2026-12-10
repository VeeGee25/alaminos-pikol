import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/auth/RoleGate";
import { BookingStatusBadge, LinkTabs } from "@/components/booking/BookingBits";
import { LiveBookings } from "@/components/booking/LiveBookings";
import { ResponseCountdown } from "@/components/booking/ResponseCountdown";
import { Card } from "@/components/ui/Card";
import { buttonClasses } from "@/components/ui/Button";
import { requireUser } from "@/lib/auth/guards";
import { getMyBookings, type PlayerTab } from "@/lib/bookings/queries";
import { bookingTimeLabel, effectiveStatus, hoursLabel, playerPaymentStep } from "@/lib/bookings/status";
import { Badge } from "@/components/ui/Badge";
import { peso } from "@/lib/schedule";

export const metadata: Metadata = { title: "My bookings" };

const TABS: Array<{ id: PlayerTab; label: string; empty: string }> = [
  { id: "upcoming", label: "Upcoming", empty: "No upcoming bookings." },
  { id: "past", label: "Past", empty: "No past bookings yet." },
  { id: "cancelled", label: "Cancelled", empty: "No cancelled or declined bookings." },
];

async function BookingsContent({ searchParams }: PageProps<"/bookings">) {
  const { userId } = await requireUser("/bookings");
  const { tab: raw } = await searchParams;
  const tab = TABS.find((t) => t.id === raw) ?? TABS[0];
  const bookings = await getMyBookings(userId, tab.id);
  const now = new Date();

  return (
    <div className="space-y-4">
      <LiveBookings filter={`booked_by=eq.${userId}`} />
      <LinkTabs
        label="Booking lists"
        items={TABS.map((t) => ({ href: t.id === "upcoming" ? "/bookings" : `/bookings?tab=${t.id}`, label: t.label, active: t.id === tab.id }))}
      />

      {bookings.length === 0 ? (
        <Card className="space-y-3 text-center">
          <p className="font-medium">{tab.empty}</p>
          {tab.id === "upcoming" && (
            <>
              <p className="text-sm text-muted">Pick a venue, choose your hours, and book in a few taps.</p>
              <Link href="/venues" className={buttonClasses({ className: "mx-auto" })}>
                Find a court
              </Link>
            </>
          )}
        </Card>
      ) : (
        <ul className="space-y-3">
          {bookings.map((b) => {
            const status = effectiveStatus(b.status, b.respond_by, now);
            return (
              <li key={b.id}>
                <Link
                  href={`/bookings/${b.id}`}
                  className="block rounded-card border border-border bg-surface p-4 transition-colors hover:border-primary"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{b.court.venue.name}</p>
                      <p className="text-sm text-muted">{b.court.name}</p>
                    </div>
                    <span className="flex flex-wrap gap-1">
                      {playerPaymentStep(status, b.payment_method, b.payment_status, b.starts_at, now) === "send_proof" && (
                        <Badge tone="warning">Payment due</Badge>
                      )}
                      {b.payment_status === "paid" && <Badge tone="success">Paid</Badge>}
                      <BookingStatusBadge status={status} />
                    </span>
                  </div>
                  <p className="mt-2 text-sm font-medium">{bookingTimeLabel(b.starts_at, b.ends_at)}</p>
                  <p className="text-sm text-muted">
                    {hoursLabel(b.hours)} · {peso(b.total_amount)}
                    {status === "pending" && b.respond_by && (
                      <>
                        {" · "}
                        <ResponseCountdown respondBy={b.respond_by} />
                      </>
                    )}
                  </p>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export default function BookingsPage(props: PageProps<"/bookings">) {
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="text-2xl font-bold">My bookings</h1>
      <Suspense fallback={<PageSkeleton />}>
        <BookingsContent {...props} />
      </Suspense>
    </div>
  );
}
