import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { PageSkeleton } from "@/components/auth/RoleGate";
import { Icon } from "@/components/layout/Icon";
import { EditorSection } from "@/components/owner/EditorSection";
import { PageHeader } from "@/components/owner/PageHeader";
import { VenueStatusBadge } from "@/components/owner/VenueStatusBadge";
import { Badge } from "@/components/ui/Badge";
import { LinkButton } from "@/components/ui/Button";
import { requireRole } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Venue · Admin" };

/** What the operator needs when an owner is stuck: what's set up, what's missing, and how to reach them. */
async function AdminVenueContent({ params }: PageProps<"/admin/venues/[id]">) {
  const { id } = await params;
  if (!z.guid().safeParse(id).success) notFound();
  await requireRole("admin", `/admin/venues/${id}`);

  const supabase = await createClient();
  const { data: venue } = await supabase
    .from("venues")
    .select(
      "id, name, slug, barangay, lat, is_published, is_suspended, owner:profiles!venues_owner_id_fkey(full_name, mobile_number), courts(id, name, is_active, created_at), sheet_links(status, last_error)",
    )
    .eq("id", id)
    .is("deleted_at", null)
    .maybeSingle();
  if (!venue) notFound();

  const courts = [...venue.courts].sort((a, b) => a.created_at.localeCompare(b.created_at));
  const sheet = [venue.sheet_links].flat()[0];
  const checks = [
    { done: courts.length > 0, label: "Courts added" },
    { done: courts.some((c) => c.is_active), label: "A court active, with a rate for every open hour" },
    { done: venue.lat !== null, label: "Pinned on the map" },
    { done: venue.is_published, label: "Published by the owner" },
  ];
  const phone = venue.owner?.mobile_number;

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <PageHeader
        title={venue.name}
        badge={<VenueStatusBadge published={venue.is_published} suspended={venue.is_suspended} />}
        description={`${venue.barangay} · Owner: ${venue.owner?.full_name ?? "Unknown"}`}
        back={{ href: "/admin/venues", label: "Venues" }}
      />
      <div className="flex flex-wrap gap-2">
        {phone && (
          <LinkButton external href={`tel:${phone}`} variant="secondary">
            Call owner
          </LinkButton>
        )}
        <LinkButton href={`/admin/venues/${venue.id}/sheet`} variant="secondary">
          Google Sheet
        </LinkButton>
        {venue.is_published && !venue.is_suspended && (
          <LinkButton href={`/venues/${venue.slug}`} variant="secondary">
            View venue page
          </LinkButton>
        )}
      </div>
      <EditorSection id="setup" icon="check" title="Setup">
        <ul className="space-y-2 text-sm">
          {checks.map((c) => (
            <li key={c.label} className="flex items-center gap-3">
              <Icon name={c.done ? "check" : "x"} className={c.done ? "h-5 w-5 text-success" : "h-5 w-5 text-error"} />
              <span>
                {c.label}
                <span className="sr-only">: {c.done ? "done" : "missing"}</span>
              </span>
            </li>
          ))}
        </ul>
        {sheet && (
          <p className="text-sm text-muted">
            {sheet.last_error ? `Google Sheet failing: ${sheet.last_error}` : sheet.status === "active" ? "Google Sheet connected." : "Google Sheet waiting to be verified."}
          </p>
        )}
      </EditorSection>
      <EditorSection id="courts" icon="court" title={`Courts (${courts.length})`}>
        {courts.length === 0 ? (
          <p className="text-sm text-muted">The owner hasn’t added a court yet.</p>
        ) : (
          <ul className="divide-y divide-border text-sm">
            {courts.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-3 py-2">
                <span className="font-medium">{c.name}</span>
                <Badge tone={c.is_active ? "success" : "neutral"}>{c.is_active ? "Active" : "Inactive"}</Badge>
              </li>
            ))}
          </ul>
        )}
      </EditorSection>
    </div>
  );
}

export default function AdminVenuePage(props: PageProps<"/admin/venues/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AdminVenueContent {...props} />
    </Suspense>
  );
}
