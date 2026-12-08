import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/auth/RoleGate";
import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { buttonClasses } from "@/components/ui/Button";
import { VenueStatusBadge } from "@/components/owner/VenueStatusBadge";
import { requireRole } from "@/lib/auth/guards";
import { formatManila } from "@/lib/time";
import { getOwnerVenues } from "@/lib/venues/queries";

export const metadata: Metadata = { title: "Your venues" };

async function OwnerVenuesPageContent() {
  const { userId } = await requireRole("owner", "/owner/venues");
  const venues = await getOwnerVenues(userId);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Venues & courts</h1>
        <Link href="/owner/venues/new" className={buttonClasses()}>
          Add venue
        </Link>
      </div>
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
                className="block h-full rounded-card border border-border bg-surface p-5 hover:border-primary"
              >
                <div className="flex items-start justify-between gap-3">
                  <p className="font-semibold">{v.name}</p>
                  <VenueStatusBadge published={v.is_published} suspended={v.is_suspended} />
                </div>
                <p className="mt-1 text-sm text-muted">{v.barangay}</p>
                <p className="mt-3 text-sm">
                  {v.court_count === 0
                    ? "No courts yet"
                    : `${v.active_court_count} of ${v.court_count} court${v.court_count === 1 ? "" : "s"} active`}
                </p>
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
