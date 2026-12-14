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

export const metadata: Metadata = { title: "Bookings · Admin" };

const VIEWS: Array<{ value: BookingView; label: string }> = [
  { value: "all", label: "Newest" },
  { value: "today", label: "Today" },
  { value: "upcoming", label: "Upcoming" },
  { value: "past", label: "Past" },
];

async function AdminBookingsContent({ searchParams }: PageProps<"/admin/bookings">) {
  await requireRole("admin", "/admin/bookings");
  const { view: raw } = await searchParams;
  const view = VIEWS.find((v) => v.value === raw)?.value ?? "all";
  const bookings = await getAdminBookings(view);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold">Bookings</h1>
        <p className="text-muted">Up to 50 bookings across all venues. Owners accept, reject and collect payment.</p>
      </div>

      <LinkTabs
        label="Which bookings"
        items={VIEWS.map((v) => ({
          href: v.value === "all" ? "/admin/bookings" : `/admin/bookings?view=${v.value}`,
          label: v.label,
          active: v.value === view,
        }))}
      />

      {bookings.length === 0 ? (
        <Card className="text-center text-sm text-muted">No bookings here.</Card>
      ) : (
        <Card className="p-0">
          <ul className="divide-y divide-border">
            {bookings.map((b) => {
              const status = effectiveStatus(b.status, b.respond_by);
              return (
                <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 p-4">
                  <div className="min-w-0">
                    <p className="font-semibold">{b.player?.full_name ?? "Unknown player"}</p>
                    <p className="text-sm text-muted">
                      {b.court.venue.name} · {b.court.name} · {bookingTimeLabel(b.starts_at, b.ends_at)}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-sm font-semibold tabular-nums">{peso(b.total_amount)}</span>
                    <Badge tone={statusTone(status)}>{statusLabel(status, "owner")}</Badge>
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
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
