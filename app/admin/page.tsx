import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { PageSkeleton } from "@/components/auth/RoleGate";
import { requireRole } from "@/lib/auth/guards";
import { getAdminOverview } from "@/lib/admin/queries";
import { cn } from "@/lib/cn";

export const metadata: Metadata = { title: "Admin" };

function Tile({
  href,
  label,
  value,
  note,
  attention = false,
}: {
  href: string;
  label: string;
  value: number;
  note: string;
  attention?: boolean;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "block rounded-card border bg-surface p-5 hover:border-primary",
        attention ? "border-pending/60 bg-pending-soft/40" : "border-border",
      )}
    >
      <p className="text-sm font-semibold">{label}</p>
      <p className="mt-1 text-3xl font-bold">{value}</p>
      <p className={cn("mt-1 text-sm", attention ? "font-medium text-pending" : "text-muted")}>{note}</p>
    </Link>
  );
}

async function AdminPageContent() {
  await requireRole("admin", "/admin");
  const o = await getAdminOverview();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Admin</h1>
        <p className="mt-1 text-sm text-muted">Approve owners, moderate venues, users and reviews, and see how bookings are going.</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Tile
          href="/admin/applications"
          label="Owner applications"
          value={o.pendingApplications}
          note={o.pendingApplications ? "Waiting for review" : "Nothing waiting"}
          attention={o.pendingApplications > 0}
        />
        <Tile
          href="/admin/stats"
          label="Bookings this week"
          value={o.bookingsThisWeek}
          note="Pending and confirmed, from Monday"
        />
        <Tile
          href="/admin/venues?filter=live"
          label="Live venues"
          value={o.liveVenues}
          note={o.suspendedVenues ? `${o.suspendedVenues} suspended` : "None suspended"}
        />
        <Tile
          href="/admin/users"
          label="Users"
          value={o.users}
          note={`${o.owners} ${o.owners === 1 ? "owner" : "owners"}`}
        />
        <Tile
          href="/admin/users?suspended=1"
          label="Suspended accounts"
          value={o.suspendedUsers}
          note="Can browse, can't book or review"
        />
        <Tile
          href="/admin/reviews?filter=hidden"
          label="Hidden reviews"
          value={o.hiddenReviews}
          note="Not shown on venue pages"
        />
      </div>
    </div>
  );
}

export default function AdminPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AdminPageContent />
    </Suspense>
  );
}
