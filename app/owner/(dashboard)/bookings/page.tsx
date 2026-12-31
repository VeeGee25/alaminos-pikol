import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/auth/RoleGate";
import { LinkTabs } from "@/components/booking/BookingBits";
import { OwnerDecidedBanner } from "@/components/booking/OwnerDecidedBanner";
import { LiveBookings } from "@/components/booking/LiveBookings";
import { Icon, type IconName } from "@/components/layout/Icon";
import { BookingFilters } from "@/components/owner/BookingFilters";
import { BookingTable } from "@/components/owner/BookingTable";
import { PageHeader } from "@/components/owner/PageHeader";
import { Card } from "@/components/ui/Card";
import { requireRole } from "@/lib/auth/guards";
import { getOwnerBookingList, getOwnerBookings, type OwnerTab } from "@/lib/bookings/queries";
import { getOwnerVenueCourts } from "@/lib/closures/queries";
import { getPlayerRecords } from "@/lib/payments/queries";
import { cn } from "@/lib/cn";
import { filterBookings, paginate, parseDateFilter } from "@/lib/owner/booking-list";
import { manilaDateString } from "@/lib/time";

export const metadata: Metadata = { title: "Bookings" };

const TABS: Array<{ id: OwnerTab; label: string; icon: IconName; empty: string }> = [
  { id: "requests", label: "Requests", icon: "list", empty: "No requests waiting. New ones show up here right away." },
  { id: "upcoming", label: "Upcoming", icon: "calendar", empty: "No upcoming bookings." },
  { id: "past", label: "Past", icon: "clock", empty: "No past bookings yet." },
  { id: "cancelled", label: "Closed out", icon: "xCircle", empty: "No rejected or cancelled bookings." },
];

function one(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v) ?? "";
}

function PageArrow({ href, icon, label }: { href: string | null; icon: IconName; label: string }) {
  const cls = "flex h-11 w-11 items-center justify-center rounded-full border border-border bg-surface";
  return href ? (
    <Link href={href} scroll={false} aria-label={label} className={cn(cls, "text-primary hover:bg-primary-light")}>
      <Icon name={icon} />
    </Link>
  ) : (
    <span aria-hidden="true" className={cn(cls, "text-muted opacity-40")}>
      <Icon name={icon} />
    </span>
  );
}

async function OwnerBookingsContent({ searchParams }: PageProps<"/owner/bookings">) {
  const { userId } = await requireRole("owner", "/owner/bookings");
  const sp = await searchParams;
  const tab = TABS.find((t) => t.id === sp.tab) ?? TABS[0];
  const q = one(sp.q);
  const date = parseDateFilter(sp.date);
  const [all, venues, requests] = await Promise.all([
    getOwnerBookingList(userId, tab.id),
    getOwnerVenueCourts(userId),
    tab.id === "requests" ? null : getOwnerBookings(userId, "requests"),
  ]);
  const courts = venues.flatMap((v) =>
    v.courts.map((c) => ({ id: c.id, label: venues.length > 1 ? `${v.name} · ${c.name}` : c.name })),
  );
  const court = courts.find((c) => c.id === sp.court)?.id ?? "";
  const now = new Date();
  const found = filterBookings(all, { q, date, court, today: manilaDateString(now) });
  const page = paginate(found, Number(one(sp.page)));
  const requestCount = requests ? requests.length : all.length;

  const href = (id: OwnerTab) => (id === "requests" ? "/owner/bookings" : `/owner/bookings?tab=${id}`);
  const pageHref = (n: number) => {
    const query = new URLSearchParams({
      ...(tab.id !== "requests" && { tab: tab.id }),
      ...(q && { q }),
      ...(date !== "all" && { date }),
      ...(court && { court }),
      page: String(n),
    });
    return `/owner/bookings?${query}`;
  };
  const filtered = !!(q || court || date !== "all");
  const records = await getPlayerRecords(
    page.items.flatMap((i) => (i.source === "app" && i.booking.status === "pending" ? [i.booking.booked_by] : [])),
  );

  return (
    <div className="space-y-5">
      <LiveBookings />
      <OwnerDecidedBanner value={sp.decided} booking={sp.booking} />
      <div className="border-b border-border pb-3">
        <LinkTabs
          variant="underline"
          label="Booking lists"
          items={TABS.map((t) => ({
            href: href(t.id),
            label: t.label,
            icon: t.icon,
            count: t.id === "requests" && requestCount > 0 ? requestCount : undefined,
            active: t.id === tab.id,
          }))}
        />
      </div>

      {(all.length > 0 || filtered) && (
      <div className="flex flex-wrap items-center justify-between gap-4">
        <BookingFilters tab={tab.id} q={q} date={date} court={court} courts={courts} />
        <div className="flex items-center gap-2">
          <p className="mr-2 text-sm text-muted" role="status">
            {page.from}–{page.to} of {page.total} {page.total === 1 ? "booking" : "bookings"}
          </p>
          <PageArrow icon="chevronLeft" label="Previous page" href={page.page > 1 ? pageHref(page.page - 1) : null} />
          <PageArrow icon="chevronRight" label="Next page" href={page.page < page.pages ? pageHref(page.page + 1) : null} />
        </div>
      </div>
      )}

      {page.total === 0 ? (
        <Card className="text-center text-sm text-muted">
          {filtered ? (
            <>
              No bookings match.{" "}
              <Link href={href(tab.id)} className="font-semibold text-primary hover:underline">
                Clear filters
              </Link>
            </>
          ) : (
            tab.empty
          )}
        </Card>
      ) : (
        <BookingTable items={page.items} now={now} returnTo={href(tab.id)} records={records} />
      )}
    </div>
  );
}

export default function OwnerBookingsPage(props: PageProps<"/owner/bookings">) {
  return (
    <div className="space-y-5">
      <PageHeader
        title="Bookings"
        description="Accept new requests and keep track of every booking at your venues."
      />
      <Suspense fallback={<PageSkeleton />}>
        <OwnerBookingsContent {...props} />
      </Suspense>
    </div>
  );
}
