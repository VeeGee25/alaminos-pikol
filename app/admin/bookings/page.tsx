import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/auth/RoleGate";
import { LinkTabs } from "@/components/booking/BookingBits";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { getAdminBookings, type BookingView } from "@/lib/admin/dashboard";
import { requireRole } from "@/lib/auth/guards";
import { bookingTimeLabel, effectiveStatus, statusLabel, statusTone } from "@/lib/bookings/status";
import { peso } from "@/lib/schedule";
import { PageHeader } from "@/components/owner/PageHeader";
import { Icon, type IconName } from "@/components/layout/Icon";

export const metadata: Metadata = { title: "Bookings · Admin" };

const VIEWS: Array<{ value: BookingView; label: string; icon: IconName }> = [
  { value: "all", label: "Newest", icon: "list" },
  { value: "today", label: "Today", icon: "clock" },
  { value: "upcoming", label: "Upcoming", icon: "calendar" },
  { value: "past", label: "Past", icon: "check" },
];

const cols = "lg:grid-cols-[1.6fr_1.4fr_1.2fr_0.7fr_1fr]";

async function AdminBookingsContent({ searchParams }: PageProps<"/admin/bookings">) {
  await requireRole("admin", "/admin/bookings");
  const { view: raw } = await searchParams;
  const view = VIEWS.find((v) => v.value === raw)?.value ?? "all";
  const bookings = await getAdminBookings(view);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Bookings"
        description="Up to 50 bookings across all venues. Owners accept, reject and collect payment."
      />

      <LinkTabs
        variant="underline"
        label="Which bookings"
        items={VIEWS.map((v) => ({
          icon: v.icon,
          href: v.value === "all" ? "/admin/bookings" : `/admin/bookings?view=${v.value}`,
          label: v.label,
          active: v.value === view,
        }))}
      />

      {bookings.length === 0 ? (
        <Card className="text-center text-sm text-muted">No bookings here.</Card>
      ) : (
        <div className="overflow-hidden rounded-card border border-border bg-surface shadow-sm">
          <div aria-hidden="true" className={`hidden gap-3 bg-primary-light/60 px-5 py-4 text-sm font-semibold lg:grid ${cols}`}>
            <span>Date &amp; Time</span>
            <span>Booking Details</span>
            <span>Booked by</span>
            <span>Total</span>
            <span>Status</span>
          </div>
          <ul className="divide-y divide-border">
            {bookings.map((b) => {
              const status = effectiveStatus(b.status, b.respond_by);
              return (
                <li key={b.id} className={`grid items-center gap-3 p-5 sm:grid-cols-2 ${cols}`}>
                  <div className="flex items-center gap-3">
                    <Icon name="calendar" className="h-6 w-6 shrink-0 text-primary" />
                    <p className="font-semibold">{bookingTimeLabel(b.starts_at, b.ends_at)}</p>
                  </div>
                  <div className="flex min-w-0 items-center gap-3">
                    <Icon name="court" className="h-6 w-6 shrink-0 text-primary" />
                    <div className="min-w-0">
                      <p className="break-words font-semibold">{b.court.venue.name}</p>
                      <p className="text-sm text-muted">{b.court.name}</p>
                    </div>
                  </div>
                  <div className="flex min-w-0 items-center gap-3">
                    <Icon name="user" className="h-6 w-6 shrink-0 text-primary" />
                    <p className="break-words font-medium">{b.player?.full_name ?? "Unknown player"}</p>
                  </div>
                  <p className="font-semibold tabular-nums">{b.total_amount === null ? "—" : peso(b.total_amount)}</p>
                  <div>
                    {b.fromSheet ? (
                      <Badge tone="neutral">From sheet</Badge>
                    ) : (
                      <Badge tone={statusTone(status)}>{statusLabel(status, "owner")}</Badge>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

export default function AdminBookingsPage(props: PageProps<"/admin/bookings">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AdminBookingsContent {...props} />
    </Suspense>
  );
}
