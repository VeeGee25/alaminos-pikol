import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/auth/RoleGate";
import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { LinkButton } from "@/components/ui/Button";
import { VenueStatusBadge } from "@/components/owner/VenueStatusBadge";
import { requireRole } from "@/lib/auth/guards";
import { formatManila } from "@/lib/time";
import { getOwnerVenues } from "@/lib/venues/queries";
import { PageHeader } from "@/components/owner/PageHeader";
import { Icon } from "@/components/layout/Icon";

export const metadata: Metadata = { title: "Your venues" };

async function OwnerVenuesPageContent() {
  const { userId } = await requireRole("owner", "/owner/venues");
  const venues = await getOwnerVenues(userId);

  return (
    <div className="space-y-4">
      <PageHeader
        title="Venues & courts"
        actions={
          <LinkButton href="/owner/venues/new">
            <Icon name="plus" className="h-4 w-4" />
            Add venue
          </LinkButton>
        }
      />
      {venues.length === 0 ? (
        <Card>
          <p className="font-medium">No venues yet.</p>
          <p className="mt-1 text-sm text-muted">Add a venue to start listing your courts.</p>
        </Card>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {venues.map((v) => (
            <li key={v.id}>
              <Link
                href={`/owner/venues/${v.id}`}
                className="block h-full rounded-card border border-border bg-surface p-5 shadow-sm hover:border-primary"
              >
                <div className="flex items-start justify-between gap-3">
                  <p className="flex items-center gap-3 font-semibold">
                    <Icon name="store" className="h-6 w-6 shrink-0 text-primary" />
                    {v.name}
                  </p>
                  <VenueStatusBadge published={v.is_published} suspended={v.is_suspended} />
                </div>
                <p className="mt-1 text-sm text-muted">{v.barangay}</p>
                <p className="mt-3 text-sm">
                  {v.court_count === 0
                    ? "No courts yet"
                    : `${v.active_court_count} of ${v.court_count} court${v.court_count === 1 ? "" : "s"} active`}
                </p>
                {(v.is_suspended || !v.is_published) && (
                  <p className="mt-1 text-sm font-medium text-pending">
                    {v.is_suspended ? "Suspended by an admin. Players can't see it." : "Not published yet. Open it to finish."}
                  </p>
                )}
                <p className="mt-1 text-xs text-muted">Updated {formatManila(v.updated_at, "MMM d, yyyy")}</p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function OwnerVenuesPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <OwnerVenuesPageContent />
    </Suspense>
  );
}
