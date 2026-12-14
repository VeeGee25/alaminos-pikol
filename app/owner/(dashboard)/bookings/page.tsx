import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/auth/RoleGate";
import { DecidedBanner, LinkTabs } from "@/components/booking/BookingBits";
import { LiveBookings } from "@/components/booking/LiveBookings";
import { OwnerBookingCard, OwnerSheetCard } from "@/components/booking/OwnerBookingCard";
import { Card } from "@/components/ui/Card";
import { requireRole } from "@/lib/auth/guards";
import { getOwnerBookingList, type OwnerTab } from "@/lib/bookings/queries";

export const metadata: Metadata = { title: "Bookings" };

const TABS: Array<{ id: OwnerTab; label: string; empty: string }> = [
  { id: "requests", label: "Requests", empty: "No requests waiting. New ones show up here right away." },
  { id: "upcoming", label: "Upcoming", empty: "No upcoming bookings." },
  { id: "past", label: "Past", empty: "No past bookings yet." },
  { id: "cancelled", label: "Rejected & cancelled", empty: "Nothing here." },
];

async function OwnerBookingsContent({ searchParams }: PageProps<"/owner/bookings">) {
  const { userId } = await requireRole("owner", "/owner/bookings");
  const { tab: raw, decided } = await searchParams;
  const tab = TABS.find((t) => t.id === raw) ?? TABS[0];
  const items = await getOwnerBookingList(userId, tab.id);
  const now = new Date();
  const href = (id: OwnerTab) => (id === "requests" ? "/owner/bookings" : `/owner/bookings?tab=${id}`);

  return (
    <div className="space-y-4">
      <LiveBookings alertOnRequest />
      <DecidedBanner value={decided} />
      <LinkTabs label="Booking lists" items={TABS.map((t) => ({ href: href(t.id), label: t.label, active: t.id === tab.id }))} />
      {items.length === 0 ? (
        <Card className="text-center text-sm text-muted">{tab.empty}</Card>
      ) : (
        <ul className="space-y-3">
          {items.map((item) => (
            <li key={item.id}>
              {item.source === "app" ? (
                <OwnerBookingCard booking={item.booking} now={now} returnTo={href(tab.id)} />
              ) : (
                <OwnerSheetCard reservation={item.reservation} />
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function OwnerBookingsPage(props: PageProps<"/owner/bookings">) {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Bookings</h1>
      <Suspense fallback={<PageSkeleton />}>
        <OwnerBookingsContent {...props} />
      </Suspense>
    </div>
  );
}
