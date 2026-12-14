import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/auth/RoleGate";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { CourtActiveForm, CourtDetailsForm, DeleteCourtForm } from "@/components/owner/CourtForms";
import { EditorSection } from "@/components/owner/EditorSection";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { requireRole } from "@/lib/auth/guards";
import { describeGaps, groupedHours, pricingGaps } from "@/lib/schedule";
import { formatManila } from "@/lib/time";
import { getOwnerCourt } from "@/lib/venues/queries";

export const metadata: Metadata = { title: "Edit court" };

async function OwnerCourtPageContent({ params, searchParams }: PageProps<"/owner/courts/[id]">) {
  const { id } = await params;
  const { created } = await searchParams;
  if (!z.guid().safeParse(id).success) notFound();
  const { userId } = await requireRole("owner", `/owner/courts/${id}`);
  const detail = await getOwnerCourt(id, userId);
  if (!detail) notFound();
  const { court, venue } = detail;

  const gaps = describeGaps(pricingGaps(court.hours, court.rates));
  const problems = [
    ...(court.hours.length === 0 ? ["Set the venue's opening hours."] : []),
    ...(gaps.length > 0 ? [`Add venue rates for every open hour (missing: ${gaps.slice(0, 3).join(", ")}${gaps.length > 3 ? "…" : ""}).`] : []),
  ];

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <Link href={`/owner/venues/${venue.id}#courts`} className="text-sm font-medium text-primary hover:underline">
          ← {venue.name}
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold">{court.name}</h1>
          {court.is_active ? <Badge tone="success">Active</Badge> : <Badge>Inactive</Badge>}
        </div>
      </div>

      {created === "1" && (
        <Alert tone="success">
          {court.hours.length > 0
            ? `Court added with ${venue.name}'s hours, rates and booking window.${court.is_active ? " It's live." : ""}`
            : `Court added. Set ${venue.name}'s hours and rates, then activate the court.`}
        </Alert>
      )}

      <EditorSection id="schedule" title="Hours, rates & booking window">
        <p className="text-sm text-muted">
          These are set for the whole venue, so every court shares them.
        </p>
        <ul className="space-y-1 text-sm">
          <li>
            <span className="font-medium">Hours:</span>{" "}
            {court.hours.length > 0
              ? groupedHours(court.hours).map((g) => `${g.days} ${g.label}`).join(" · ")
              : "Not set yet"}
          </li>
          <li>
            <span className="font-medium">Bookable until:</span>{" "}
            {court.bookable_until ? formatManila(`${court.bookable_until}T12:00:00+08:00`, "EEE, MMM d, yyyy") : "Not open yet"}
          </li>
        </ul>
        <div className="flex flex-wrap gap-4 text-sm font-medium">
          <Link href={`/owner/venues/${venue.id}#schedule`} className="text-primary hover:underline">
            Edit venue hours & rates →
          </Link>
          <Link href={`/owner/venues/${venue.id}#window`} className="text-primary hover:underline">
            Edit booking window →
          </Link>
        </div>
      </EditorSection>

      <EditorSection id="status" title="Availability">
        <CourtActiveForm courtId={court.id} active={court.is_active} problems={problems} />
      </EditorSection>

      <EditorSection id="court-details" title="Court details">
        <CourtDetailsForm court={court} />
      </EditorSection>

      <EditorSection id="delete" title="Delete court">
        <DeleteCourtForm courtId={court.id} venueId={venue.id} active={court.is_active} />
      </EditorSection>
    </div>
  );
}

export default function OwnerCourtPage(props: PageProps<"/owner/courts/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <OwnerCourtPageContent {...props} />
    </Suspense>
  );
}
