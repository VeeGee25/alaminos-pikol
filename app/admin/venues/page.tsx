import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/auth/RoleGate";
import { VenueDeleteForm, VenueSuspendForm } from "@/components/admin/ModerationForms";
import { Alert } from "@/components/ui/Alert";
import { LinkTabs } from "@/components/booking/BookingBits";
import { VenueStatusBadge } from "@/components/owner/VenueStatusBadge";
import { LinkButton } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { requireRole } from "@/lib/auth/guards";
import { getAdminVenues, type AdminVenueFilter } from "@/lib/admin/queries";
import { formatManila } from "@/lib/time";
import { PageHeader } from "@/components/owner/PageHeader";
import { Icon, type IconName } from "@/components/layout/Icon";

export const metadata: Metadata = { title: "Venues · Admin" };

const FILTERS: Array<{ value: AdminVenueFilter; label: string; icon: IconName }> = [
  { value: "all", label: "All", icon: "list" },
  { value: "live", label: "Live", icon: "eye" },
  { value: "unpublished", label: "Drafts", icon: "pencil" },
  { value: "suspended", label: "Suspended", icon: "xCircle" },
];

async function AdminVenuesContent({ searchParams }: PageProps<"/admin/venues">) {
  await requireRole("admin", "/admin/venues");
  const { filter: raw, deleted, created } = await searchParams;
  const filter = FILTERS.find((f) => f.value === raw)?.value ?? "all";
  const venues = await getAdminVenues(filter);
  const returnTo = filter === "all" ? "/admin/venues" : `/admin/venues?filter=${filter}`;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Venues"
        description="Suspending a venue hides it from search, the map and its public page, and stops new bookings. Bookings already made stay, and the owner is notified. Deleting is for good: a venue that was never booked is removed, and one with bookings is hidden for good, its upcoming bookings cancelled and past ones kept for the records."
        actions={
          <LinkButton href="/admin/venues/new">
            <Icon name="plus" className="h-4 w-4" />
            Add venue
          </LinkButton>
        }
      />
      {created === "1" && (
        <Alert tone="success">Venue added as a draft. The owner sets up courts, prices and payment, then publishes it.</Alert>
      )}
      {deleted === "venue" && <Alert tone="success">Venue deleted. The owner was notified.</Alert>}
      {deleted === "archived" && (
        <Alert tone="success">
          Venue deleted. Its upcoming bookings were cancelled and the players told; past bookings are kept. The owner was
          notified.
        </Alert>
      )}

      <LinkTabs
        variant="underline"
        label="Filter venues"
        items={FILTERS.map((f) => ({
          icon: f.icon,
          href: f.value === "all" ? "/admin/venues" : `/admin/venues?filter=${f.value}`,
          label: f.label,
          active: f.value === filter,
        }))}
      />

      {venues.length === 0 ? (
        <Card className="text-center text-sm text-muted">No venues here.</Card>
      ) : (
        <ul className="space-y-3">
          {venues.map((v) => (
            <li key={v.id}>
              <Card className="space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex min-w-0 items-start gap-3">
                    <Icon name="store" className="mt-0.5 h-6 w-6 shrink-0 text-primary" />
                    <div className="min-w-0">
                    <p className="font-semibold">
                      {v.is_published && !v.is_suspended ? (
                        <Link href={`/venues/${v.slug}`} className="hover:underline">
                          {v.name}
                        </Link>
                      ) : (
                        v.name
                      )}
                    </p>
                    <p className="text-sm text-muted">
                      {v.barangay} · {v.active_court_count}/{v.court_count} courts active · added{" "}
                      {formatManila(v.created_at, "MMM d, yyyy")}
                    </p>
                    </div>
                  </div>
                  <VenueStatusBadge published={v.is_published} suspended={v.is_suspended} />
                </div>
                <p className="text-sm">
                  <span className="text-muted">Owner: </span>
                  {v.owner?.full_name ?? "Unknown"}
                  {v.owner?.mobile_number && (
                    <>
                      {" · "}
                      <a href={`tel:${v.owner.mobile_number}`} className="text-primary hover:underline">
                        {v.owner.mobile_number}
                      </a>
                    </>
                  )}
                </p>
                <div className="flex flex-wrap items-start gap-x-6 gap-y-3">
                  <VenueSuspendForm venueId={v.id} venueName={v.name} suspended={v.is_suspended} />
                  <VenueDeleteForm venueId={v.id} venueName={v.name} returnTo={returnTo} />
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function AdminVenuesPage(props: PageProps<"/admin/venues">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AdminVenuesContent {...props} />
    </Suspense>
  );
}
