import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/auth/RoleGate";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import {
  BookableUntilForm,
  CopyScheduleForm,
  CourtActiveForm,
  CourtDetailsForm,
  DeleteCourtForm,
} from "@/components/owner/CourtForms";
import { EditorSection } from "@/components/owner/EditorSection";
import { ScheduleEditor } from "@/components/owner/ScheduleEditor";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { requireRole } from "@/lib/auth/guards";
import { describeGaps, pricingGaps } from "@/lib/schedule";
import { getOwnerCourt } from "@/lib/venues/queries";

export const metadata: Metadata = { title: "Edit court" };

async function OwnerCourtPageContent({ params, searchParams }: PageProps<"/owner/courts/[id]">) {
  const { id } = await params;
  const { created } = await searchParams;
  if (!z.guid().safeParse(id).success) notFound();
  const { userId } = await requireRole("owner", `/owner/courts/${id}`);
  const detail = await getOwnerCourt(id, userId);
  if (!detail) notFound();
  const { court, venue, siblings } = detail;

  const gaps = describeGaps(pricingGaps(court.hours, court.rates));
  const problems = [
    ...(court.hours.length === 0 ? ["Set opening hours."] : []),
    ...(gaps.length > 0 ? [`Add rates for every open hour (missing: ${gaps.slice(0, 3).join(", ")}${gaps.length > 3 ? "…" : ""}).`] : []),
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
        <Alert tone="success">Court added. Set its opening hours and rates below, then activate it.</Alert>
      )}

      <EditorSection id="schedule" title="Hours & rates">
        <ScheduleEditor
          key={court.id}
          courtId={court.id}
          isActive={court.is_active}
          initialHours={court.hours}
          initialRates={court.rates}
        />
      </EditorSection>

      {siblings.length > 0 && (
        <EditorSection
          id="copy"
          title="Copy from another court"
          description="Same hours and prices as another court at this venue? Copy them in one step."
        >
          <CopyScheduleForm courtId={court.id} siblings={siblings} />
        </EditorSection>
      )}

      <EditorSection id="status" title="Availability">
        <CourtActiveForm courtId={court.id} active={court.is_active} problems={problems} />
      </EditorSection>

      <EditorSection id="window" title="Booking window">
        <BookableUntilForm courtId={court.id} value={court.bookable_until} otherCourts={siblings.length} />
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
