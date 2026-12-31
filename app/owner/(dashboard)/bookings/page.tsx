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
import { Alert } from "@/components/ui/Alert";
import { LinkButton } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { requireRole } from "@/lib/auth/guards";
import {
  getOwnerBookingList,
  getOwnerBookings,
  getRecentlyAutoAccepted,
  OWNER_LIST_LIMIT,
  type OwnerTab,
} from "@/lib/bookings/queries";
import { bookingName, bookingTimeLabel } from "@/lib/bookings/status";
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
  { id: "cancelled", label: "Cancelled", icon: "xCircle", empty: "No rejected or cancelled bookings." },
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
  const due = tab.id === "past" && one(sp.pay) === "due";
  const [all, venues, requests, automatic] = await Promise.all([
    getOwnerBookingList(userId, tab.id),
    getOwnerVenueCourts(userId),
    tab.id === "requests" ? null : getOwnerBookings(userId, "requests"),
    tab.id === "requests" ? getRecentlyAutoAccepted(userId) : [],
  ]);
  const courts = venues.flatMap((v) =>
    v.courts.map((c) => ({ id: c.id, label: venues.length > 1 ? `${v.name} · ${c.name}` : c.name })),
  );
  const court = courts.find((c) => c.id === sp.court)?.id ?? "";
  const now = new Date();
  const found = filterBookings(all, { q, date, court, due, today: manilaDateString(now) });
  const page = paginate(found, Number(one(sp.page)));
  const requestCount = requests ? requests.length : all.length;

  const href = (id: OwnerTab) => (id === "requests" ? "/owner/bookings" : `/owner/bookings?tab=${id}`);
  const pageHref = (n: number) => {
    // Page 1 is the plain address, so a booking's back link stays short.
    const query = new URLSearchParams({
      ...(tab.id !== "requests" && { tab: tab.id }),
      ...(q && { q }),
      ...(date !== "all" && { date }),
      ...(court && { court }),
      ...(due && { pay: "due" }),
      ...(n > 1 && { page: String(n) }),
    });
    const text = query.toString();
    return text ? `/owner/bookings?${text}` : "/owner/bookings";
  };
  const filtered = !!(q || court || date !== "all" || due);
  // A short list of requests needs no tools between the owner and the Accept button.
  const tools = filtered || (all.length > 0 && (tab.id !== "requests" || page.pages > 1));
  const records = await getPlayerRecords(
    page.items.flatMap((i) => (i.source === "app" && i.booking.status === "pending" ? [i.booking.booked_by] : [])),
  );

  return (
    <div className="space-y-5">
      <LiveBookings />
      <OwnerDecidedBanner value={sp.decided} booking={sp.booking} />
      {automatic.map((b) => (
        <Alert key={b.id} tone="info">
          Accepted automatically when the time ran out: {bookingName(b)}, {bookingTimeLabel(b.starts_at, b.ends_at)}.{" "}
          <Link href={`/owner/bookings/${b.id}`} className="font-semibold underline">
            View or cancel
          </Link>
        </Alert>
      ))}
      {all.length >= OWNER_LIST_LIMIT && (
        <p className="text-sm text-muted">Only the most recent {OWNER_LIST_LIMIT.toLocaleString("en")} are listed and searched here.</p>
      )}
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

      {tools && (
        <div className="flex flex-wrap items-center justify-between gap-4">
          <BookingFilters tab={tab.id} q={q} date={date} court={court} due={due} courts={courts} />
          <div className="flex items-center gap-2">
            <p className="mr-2 text-sm text-muted" role="status">
              {page.pages > 1 ? `${page.from}–${page.to} of ` : ""}
              {page.total} {page.total === 1 ? "booking" : "bookings"}
            </p>
            {page.pages > 1 && (
              <>
                <PageArrow icon="chevronLeft" label="Previous page" href={page.page > 1 ? pageHref(page.page - 1) : null} />
                <PageArrow icon="chevronRight" label="Next page" href={page.page < page.pages ? pageHref(page.page + 1) : null} />
              </>
            )}
          </div>
        </div>
      )}

      {page.total === 0 ? (
        <Card className="text-center text-sm text-muted">
          {filtered ? (
            <>
              No bookings match.{" "}
              <Link href={href(tab.id)} className="inline-flex min-h-11 items-center font-semibold text-primary hover:underline">
                Clear filters
              </Link>
            </>
          ) : (
            tab.empty
          )}
        </Card>
      ) : (
        <BookingTable items={page.items} now={now} returnTo={pageHref(page.page)} records={records} />
      )}
    </div>
  );
}

export default function OwnerBookingsPage(props: PageProps<"/owner/bookings">) {
  return (
    <div className="space-y-5">
      <PageHeader
        title="Bookings"
        compact
        description="Accept new requests and keep track of every booking at your venues."
        actions={
          <LinkButton href="/owner/calendar" variant="secondary">
            Add walk-in
          </LinkButton>
        }
      />
      <Suspense fallback={<PageSkeleton />}>
        <OwnerBookingsContent {...props} />
      </Suspense>
    </div>
  );
}
