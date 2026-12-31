import type { Metadata } from "next";
import { Suspense } from "react";
import { ListToolbar } from "@/components/admin/ListToolbar";
import { PageSkeleton } from "@/components/auth/RoleGate";
import { Badge } from "@/components/ui/Badge";
import { EmptyList } from "@/components/admin/EmptyList";
import { getAdminBookings, getAdminCourts, type BookingView } from "@/lib/admin/dashboard";
import { requireRole } from "@/lib/auth/guards";
import { LinkButton } from "@/components/ui/Button";
import {
  bookingTimeLabel,
  effectiveStatus,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
  statusLabel,
  statusTone,
} from "@/lib/bookings/status";
import { peso } from "@/lib/schedule";
import { PageHeader } from "@/components/owner/PageHeader";
import { Icon } from "@/components/layout/Icon";

export const metadata: Metadata = { title: "Bookings · Admin" };

const VIEWS: BookingView[] = ["all", "today", "upcoming", "past"];
const PAGE_SIZE = 20;

const cols = "lg:grid-cols-[1.6fr_1.4fr_1.2fr_0.7fr_1fr]";

async function AdminBookingsContent({ searchParams }: PageProps<"/admin/bookings">) {
  await requireRole("admin", "/admin/bookings");
  const params = await searchParams;
  const text = (value: string | string[] | undefined) => (typeof value === "string" ? value : "");
  const view = VIEWS.find((v) => v === params.view) ?? "all";
  const courts = await getAdminCourts();
  const court = courts.find((c) => c.id === params.court)?.id ?? "";
  const q = text(params.q).trim().slice(0, 100);
  const date = /^\d{4}-\d{2}-\d{2}$/.test(text(params.date)) && !Number.isNaN(Date.parse(text(params.date))) ? text(params.date) : "";
  const { rows: bookings, total, page } = await getAdminBookings({
    view,
    date: date || undefined,
    courtId: court || undefined,
    q,
    page: Math.max(1, Math.floor(Number(text(params.page))) || 1),
    pageSize: PAGE_SIZE,
  });

  return (
    <div className="space-y-5">
      <PageHeader
        title="Bookings"
        description="Bookings across all venues. Owners accept, reject and collect payment."
      />

      <ListToolbar
        path="/admin/bookings"
        params={{ q, view, court, date }}
        date={{ name: "date", label: "On" }}
        filters={[
          {
            name: "view",
            label: "Dates",
            icon: "calendar",
            none: "all",
            options: [["all", "All dates"], ["today", "Today"], ["upcoming", "Upcoming"], ["past", "Past"]],
          },
          {
            name: "court",
            label: "Court",
            icon: "court",
            none: "",
            options: [["", "All courts"], ...courts.map((c): [string, string] => [c.id, c.label])],
          },
        ]}
        searchLabel="Search bookings"
        placeholder="Search by name, court, or booking ID"
        page={page}
        pageSize={PAGE_SIZE}
        total={total}
        noun={["booking", "bookings"]}
      />

      {bookings.length === 0 ? (
        <EmptyList
          text={q || date || court || view !== "all" ? "No bookings match this search and these filters." : "No bookings yet."}
          clearHref={q || date || court || view !== "all" ? "/admin/bookings" : undefined}
        />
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
                <li key={b.id}>
                  <details className="group">
                    <summary
                      className={`grid cursor-pointer list-none items-center gap-3 p-5 hover:bg-primary-light/30 sm:grid-cols-2 [&::-webkit-details-marker]:hidden ${cols}`}
                    >
                      <div className="flex items-center gap-3">
                        <Icon name="chevronDown" className="h-5 w-5 shrink-0 text-muted transition-transform group-open:rotate-180" />
                        <p className="font-semibold">{bookingTimeLabel(b.starts_at, b.ends_at)}</p>
                      </div>
                      <div className="flex min-w-0 items-center gap-3">
                        <Icon name="court" className="h-6 w-6 shrink-0 text-primary" />
                        <div className="min-w-0">
                          <p className="break-words font-semibold">{b.court.venue.name}</p>
                          <p className="text-sm text-muted">
                            {b.court.name} · Ref {b.id.slice(0, 8).toUpperCase()}
                          </p>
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
                          <Badge tone={statusTone(status)}>{statusLabel(status, "admin")}</Badge>
                        )}
                      </div>
                    </summary>
                    <div className="space-y-3 border-t border-border bg-background px-5 py-4 text-sm">
                      {b.payment_method && b.payment_status && (
                        <p>
                          {PAYMENT_METHOD_LABELS[b.payment_method]} · {PAYMENT_STATUS_LABELS[b.payment_status]}
                        </p>
                      )}
                      <p className="text-muted">Owner: {b.court.venue.owner?.full_name ?? "Unknown"}</p>
                      <div className="flex flex-wrap gap-2">
                        <LinkButton href={`/admin/venues/${b.court.venue.id}`} variant="secondary">
                          Venue
                        </LinkButton>
                        {b.court.venue.owner?.mobile_number && (
                          <LinkButton external href={`tel:${b.court.venue.owner.mobile_number}`} variant="secondary">
                            Call owner
                          </LinkButton>
                        )}
                        {!b.fromSheet && b.player?.full_name && (
                          <LinkButton href={`/admin/users?q=${encodeURIComponent(b.player.full_name)}`} variant="secondary">
                            Player account
                          </LinkButton>
                        )}
                        {b.player?.mobile_number && (
                          <LinkButton external href={`tel:${b.player.mobile_number}`} variant="secondary">
                            Call player
                          </LinkButton>
                        )}
                      </div>
                    </div>
                  </details>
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
