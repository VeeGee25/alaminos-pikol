import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AdminVenueForm } from "@/components/admin/AdminVenueForm";
import { PageSkeleton } from "@/components/auth/RoleGate";
import { Alert } from "@/components/ui/Alert";
import { Card } from "@/components/ui/Card";
import { getOwnerChoices } from "@/lib/admin/queries";
import { displayEmail } from "@/lib/claims/placeholder";
import { requireRole } from "@/lib/auth/guards";
import { PageHeader } from "@/components/owner/PageHeader";
import { EditorSection } from "@/components/owner/EditorSection";

export const metadata: Metadata = { title: "Add a venue · Admin" };

async function AddVenueContent({ searchParams }: PageProps<"/admin/venues/new">) {
  await requireRole("admin", "/admin/venues/new");
  const { owner, invited } = await searchParams;
  const users = await getOwnerChoices();
  const owners = users.map((u) => ({ id: u.id, label: `${u.full_name || "No name"} (${displayEmail(u.email)})` }));
  const ownerId = owners.find((o) => o.id === owner)?.id ?? "";

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <PageHeader title="Add a venue" back={{ href: "/admin/venues", label: "Venues" }} />
      {invited === "1" && <Alert tone="success">Invite sent. You can add their venue now or later.</Alert>}
      {owners.length === 0 ? (
        <Card className="text-sm">
          There are no court owners yet.{" "}
          <Link href="/admin/owners/new" className="font-semibold text-primary hover:underline">
            Add one first
          </Link>
          .
        </Card>
      ) : (
        <EditorSection id="new-venue" icon="store" title="Venue details">
          {users.length >= 200 && <p className="text-sm text-muted">The list shows the newest 200 owners.</p>}
          <AdminVenueForm key={ownerId} owners={owners} ownerId={ownerId} />
        </EditorSection>
      )}
    </div>
  );
}

export default function AddVenuePage(props: PageProps<"/admin/venues/new">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AddVenueContent {...props} />
    </Suspense>
  );
}
