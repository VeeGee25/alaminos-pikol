import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/auth/RoleGate";
import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { buttonClasses } from "@/components/ui/Button";
import { Icon } from "@/components/layout/Icon";
import { VenueStatusBadge } from "@/components/owner/VenueStatusBadge";
import { requireRole } from "@/lib/auth/guards";
import { getOwnerVenues } from "@/lib/venues/queries";

export const metadata: Metadata = { title: "Owner dashboard" };

async function OwnerDashboardPageContent() {
  const { userId, profile } = await requireRole("owner", "/owner");
  const venues = await getOwnerVenues(userId);
  const live = venues.filter((v) => v.is_published && !v.is_suspended).length;
  const courts = venues.reduce((n, v) => n + v.active_court_count, 0);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Hi{profile.full_name ? `, ${profile.full_name.split(" ")[0]}` : ""}</h1>
        <p className="mt-1 text-sm text-muted">Manage your venues and courts. Booking requests arrive here soon.</p>
      </div>

      <dl className="grid grid-cols-3 gap-3">
        {[
          { label: "Venues", value: venues.length },
          { label: "Live venues", value: live },
          { label: "Active courts", value: courts },
        ].map((s) => (
          <Card key={s.label} className="p-4">
            <dt className="text-xs font-medium text-muted">{s.label}</dt>
            <dd className="mt-1 text-2xl font-bold">{s.value}</dd>
          </Card>
        ))}
      </dl>

      {venues.length === 0 ? (
        <Card className="space-y-3 text-center">
          <Icon name="store" className="mx-auto h-10 w-10 text-primary" />
          <p className="font-semibold">Add your first venue</p>
          <p className="text-sm text-muted">
            Start with the name and address. Then add courts, opening hours, rates and payment details, and publish
            when you&apos;re ready.
          </p>
          <Link href="/owner/venues/new" className={buttonClasses({ className: "mx-auto" })}>
            Add a venue
          </Link>
        </Card>
      ) : (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Your venues</h2>
            <Link href="/owner/venues/new" className={buttonClasses({ variant: "secondary" })}>
              Add venue
            </Link>
          </div>
          <ul className="space-y-2">
            {venues.map((v) => (
              <li key={v.id}>
                <Link
                  href={`/owner/venues/${v.id}`}
                  className="flex items-center justify-between gap-3 rounded-card border border-border bg-surface p-4 hover:border-primary"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{v.name}</p>
                    <p className="text-sm text-muted">
                      {v.barangay} · {v.active_court_count}/{v.court_count} courts active
                    </p>
                  </div>
                  <VenueStatusBadge published={v.is_published} suspended={v.is_suspended} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <Card className="bg-primary-light/50">
        <p className="text-sm font-semibold">Coming next</p>
        <p className="mt-1 text-sm text-muted">
          Booking requests, payment proof review, today&apos;s schedule and reviews will show up on this page.
        </p>
      </Card>
    </div>
  );
}

export default function OwnerDashboardPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <OwnerDashboardPageContent />
    </Suspense>
  );
}
