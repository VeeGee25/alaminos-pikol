import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { PageSkeleton } from "@/components/auth/RoleGate";
import { requireRole } from "@/lib/auth/guards";
import { getOwnerCourt } from "@/lib/venues/queries";

/** Courts are edited from their venue's page; old links land there. */
async function CourtRedirect({ params }: PageProps<"/owner/courts/[id]">): Promise<never> {
  const { id } = await params;
  if (!z.guid().safeParse(id).success) notFound();
  const { userId } = await requireRole("owner", `/owner/courts/${id}`);
  const detail = await getOwnerCourt(id, userId);
  if (!detail) notFound();
  redirect(`/owner/venues/${detail.venue.id}?section=courts`);
}

export default function OwnerCourtPage(props: PageProps<"/owner/courts/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <CourtRedirect {...props} />
    </Suspense>
  );
}
