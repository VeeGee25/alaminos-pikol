import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/auth/RoleGate";
import { VenueDeleteForm, VenueSuspendForm } from "@/components/admin/ModerationForms";
import { Alert } from "@/components/ui/Alert";
import { ListToolbar } from "@/components/admin/ListToolbar";
import { VenueStatusBadge } from "@/components/owner/VenueStatusBadge";
import { LinkButton } from "@/components/ui/Button";
import { requireRole } from "@/lib/auth/guards";
import { getAdminVenues, getUpcomingCounts, type AdminVenue, type AdminVenueFilter } from "@/lib/admin/queries";
import { RowMenu } from "@/components/owner/RowMenu";
import { EmptyList } from "@/components/admin/EmptyList";
import { formatManila } from "@/lib/time";
import { PageHeader } from "@/components/owner/PageHeader";
import { Icon } from "@/components/layout/Icon";

export const metadata: Metadata = { title: "Venues · Admin" };

const FILTERS: Array<[AdminVenueFilter, string]> = [
  ["all", "All statuses"],
  ["live", "Live"],
  ["unpublished", "Drafts"],
  ["suspended", "Suspended"],
  ["sheet", "Sheet failing"],
];
const PAGE_SIZE = 20;
const cols = "lg:grid-cols-[1.6fr_1.2fr_0.6fr_1fr_2.75rem]";

const divider = "lg:border-l lg:border-border lg:pl-5";
const menuItem = "flex min-h-11 items-center rounded-lg px-3 text-sm font-medium hover:bg-primary-light";

/** The row's extra actions. Delete lives here, out of the way of Suspend. */
function VenueMenu({ venue, returnTo, upcoming }: { venue: AdminVenue; returnTo: string; upcoming: number }) {
  const isPublic = venue.is_published && !venue.is_suspended;
  const phone = venue.owner?.mobile_number;
  return (
    <div className="absolute right-3 top-3 lg:static lg:justify-self-end">
      <RowMenu label={`More options for ${venue.name}`} stayOpen>
        <Link href={`/admin/venues/${venue.id}/sheet`} className={menuItem}>
          Google Sheet
        </Link>
        {isPublic && (
          <Link href={`/venues/${venue.slug}`} className={menuItem}>
            View venue page
          </Link>
        )}
        {phone && (
          <a href={`tel:${phone}`} className={menuItem}>
            Call owner
          </a>
        )}
        <div className="mt-1 border-t border-border pt-1">
          <VenueDeleteForm venueId={venue.id} venueName={venue.name} returnTo={returnTo} upcoming={upcoming} />
        </div>
      </RowMenu>
    </div>
  );
}

async function AdminVenuesContent({ searchParams }: PageProps<"/admin/venues">) {
  await requireRole("admin", "/admin/venues");
  const params = await searchParams;
  const { deleted, created, changed } = params;
  const text = (value: string | string[] | undefined) => (typeof value === "string" ? value : "");
  const filter = FILTERS.find(([value]) => value === params.filter)?.[0] ?? "all";
  const q = text(params.q).trim().slice(0, 100);
  const needle = q.toLowerCase();
  const found = await getAdminVenues(filter);
  const matches = found.filter(
    (v) =>
      !needle || [v.name, v.barangay, v.owner?.full_name, v.owner?.mobile_number].some((t) => t?.toLowerCase().includes(needle)),
  );
  const lastPage = Math.max(1, Math.ceil(matches.length / PAGE_SIZE));
  const page = Math.min(lastPage, Math.max(1, Math.floor(Number(text(params.page))) || 1));
  const venues = matches.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const query = new URLSearchParams({
    ...(q && { q }),
    ...(filter !== "all" && { filter }),
    ...(page > 1 && { page: String(page) }),
  }).toString();
  const returnTo = query ? `/admin/venues?${query}` : "/admin/venues";
  const upcoming = await getUpcomingCounts(venues.map((v) => v.id));

  return (
    <div className="space-y-5">
      <PageHeader
        title="Venues"
        description="Every venue on the platform. Suspend a listing, or check what a draft still needs."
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
      {changed === "suspended" && <Alert tone="success">Venue suspended. The owner was notified.</Alert>}
      {changed === "restored" && <Alert tone="success">Venue restored. The owner was notified.</Alert>}
      {deleted === "venue" && <Alert tone="success">Venue deleted. The owner was notified.</Alert>}
      {deleted === "archived" && (
        <Alert tone="success">
          Venue deleted. Its upcoming bookings were cancelled and the players told; past bookings are kept. The owner was
          notified.
        </Alert>
      )}

      <ListToolbar
        path="/admin/venues"
        params={{ q, filter }}
        filters={[{ name: "filter", label: "Status", icon: "layers", none: "all", options: FILTERS }]}
        searchLabel="Search venues"
        placeholder="Search by venue, barangay, or owner"
        page={page}
        pageSize={PAGE_SIZE}
        total={matches.length}
        noun={["venue", "venues"]}
      />

      {found.length >= 500 && <p className="text-sm text-muted">Showing the first 500 venues by name.</p>}

      {venues.length === 0 ? (
        <EmptyList
          text={q || filter !== "all" ? "No venues match this search and status." : "No venues yet."}
          clearHref={q || filter !== "all" ? "/admin/venues" : undefined}
        />
      ) : (
        <div className="rounded-card border border-border bg-surface shadow-sm">
          <div aria-hidden="true" className={`hidden gap-3 rounded-t-card bg-primary-light/60 px-5 py-4 text-sm font-semibold lg:grid ${cols}`}>
            <span>Venue</span>
            <span>Owner</span>
            <span>Status</span>
            <span>Actions</span>
            <span />
          </div>
          <ul className="divide-y divide-border">
            {venues.map((v) => (
              <li key={v.id} className={`relative grid items-center gap-3 p-5 sm:grid-cols-2 ${cols}`}>
                <div className="flex min-w-0 items-center gap-4 pr-12 sm:pr-0">
                  <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-primary-light text-primary">
                    <Icon name="court" className="h-8 w-8" />
                  </span>
                  <div className="min-w-0">
                    <Link href={`/admin/venues/${v.id}`} className="inline-flex min-h-11 items-center break-words text-base font-bold text-primary hover:underline">
                      {v.name}
                    </Link>
                    <p className="flex items-center gap-1.5 text-sm text-muted">
                      <Icon name="pin" className="h-4 w-4 shrink-0" />
                      {v.barangay}
                    </p>
                    <p className="text-sm text-muted">
                      {v.active_court_count}/{v.court_count} courts active ·{" "}
                      <span className="whitespace-nowrap">Added {formatManila(v.created_at, "MMM d, yyyy")}</span>
                    </p>
                  </div>
                </div>
                <div className={`flex min-w-0 items-center gap-3 ${divider}`}>
                  <Icon name="user" className="h-7 w-7 shrink-0" />
                  <div className="min-w-0">
                    <p className="break-words font-semibold">{v.owner?.full_name ?? "Unknown"}</p>
                    {v.owner?.mobile_number && <p className="text-sm text-muted">{v.owner.mobile_number}</p>}
                  </div>
                </div>
                <div className={divider}>
                  <VenueStatusBadge published={v.is_published} suspended={v.is_suspended} />
                  {v.sheet_error && <p className="mt-1 text-xs font-semibold text-error">Sheet failing</p>}
                </div>
                <div className={`space-y-2 ${divider}`}>
                  <VenueSuspendForm venueId={v.id} venueName={v.name} suspended={v.is_suspended} returnTo={returnTo} />
                </div>
                <VenueMenu venue={v} returnTo={returnTo} upcoming={upcoming.get(v.id) ?? 0} />
              </li>
            ))}
          </ul>
        </div>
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
