import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/auth/RoleGate";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { AddCourtForm } from "@/components/owner/AddCourtForm";
import { BookableUntilForm } from "@/components/owner/CourtForms";
import { EditorSection } from "@/components/owner/EditorSection";
import { PaymentForm } from "@/components/owner/PaymentForm";
import { PhotoManager } from "@/components/owner/PhotoManager";
import { PolicyForm } from "@/components/owner/PolicyForm";
import { PublishCard, type ChecklistItem } from "@/components/owner/PublishCard";
import { ScheduleEditor } from "@/components/owner/ScheduleEditor";
import { SheetSync } from "@/components/owner/SheetSync";
import { VenueDetailsForm } from "@/components/owner/VenueDetailsForm";
import { VenueStatusBadge } from "@/components/owner/VenueStatusBadge";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { requireRole } from "@/lib/auth/guards";
import { describeGaps, isOpen24x7, pricingGaps, venueSchedule } from "@/lib/schedule";
import { serviceAccount } from "@/lib/sheets/google";
import { getSheetLink } from "@/lib/sheets/queries";
import { getOwnerVenue } from "@/lib/venues/queries";

export const metadata: Metadata = { title: "Edit venue" };

async function OwnerVenuePageContent({ params, searchParams }: PageProps<"/owner/venues/[id]">) {
  const { id } = await params;
  const { created } = await searchParams;
  if (!z.guid().safeParse(id).success) notFound();
  const { userId } = await requireRole("owner", `/owner/venues/${id}`);
  const detail = await getOwnerVenue(id, userId);
  if (!detail) notFound();
  const { venue, photos, courts, qrUrl } = detail;
  // Hidden until the Google service account is configured.
  const sheetAccount = serviceAccount();
  const sheetLink = sheetAccount ? await getSheetLink(venue.id) : null;

  const activeCourts = courts.filter((c) => c.is_active);
  const schedule = venueSchedule(courts);
  const scheduleGaps = describeGaps(pricingGaps(schedule.hours, schedule.rates));
  const checklist: ChecklistItem[] = [
    { label: "Pin the venue on the map", done: venue.lat !== null && venue.lng !== null, required: true, href: "#details" },
    { label: "Add a court", done: courts.length > 0, required: true, href: "#courts" },
    {
      label: "Set opening hours and rates",
      done: schedule.hours.length > 0 && scheduleGaps.length === 0,
      required: true,
      href: "#schedule",
    },
    { label: "Open bookings (booking window)", done: !!schedule.bookableUntil, required: false, href: "#window" },
    { label: "Activate at least one court", done: activeCourts.length > 0, required: true, href: "#courts" },
    { label: "Add GCash payment details", done: !!(venue.gcash_number || venue.qr_image_path), required: false, href: "#payment" },
    { label: "Add at least one photo", done: photos.length > 0, required: false, href: "#photos" },
  ];

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <Link href="/owner/venues" className="text-sm font-medium text-primary hover:underline">
          ← Venues
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold">{venue.name}</h1>
          <VenueStatusBadge published={venue.is_published} suspended={venue.is_suspended} />
        </div>
        {venue.is_published && !venue.is_suspended && (
          <Link href={`/venues/${venue.slug}`} className="text-sm font-medium text-primary hover:underline">
            View public page →
          </Link>
        )}
      </div>

      {created === "1" && (
        <Alert tone="success">Venue created. Next, add your courts, then set the venue&apos;s hours, rates and booking window.</Alert>
      )}

      <nav aria-label="Venue sections" className="-mx-1 overflow-x-auto">
        <ul className="flex gap-1 px-1 text-sm">
          {[
            ["publish", "Publish"],
            ["courts", "Courts"],
            ["schedule", "Hours & rates"],
            ["window", "Booking window"],
            ["photos", "Photos"],
            ["details", "Details & map"],
            ["payment", "Payment"],
            ["policy", "Cancellation"],
            ...(sheetAccount ? [["sheet", "Google Sheet"]] : []),
          ].map(([href, label]) => (
            <li key={href}>
              <a href={`#${href}`} className="inline-flex min-h-11 items-center whitespace-nowrap rounded-full px-3 font-medium text-muted hover:bg-primary-light hover:text-text">
                {label}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <EditorSection id="publish" title="Publish">
        <PublishCard
          venueId={venue.id}
          published={venue.is_published}
          suspended={venue.is_suspended}
          checklist={checklist}
        />
      </EditorSection>

      <EditorSection id="courts" title="Courts" description="Every court follows the venue's hours, rates and booking window. A new court copies them and goes live with the others.">
        {courts.length > 0 && (
          <ul className="divide-y divide-border rounded-xl border border-border">
            {courts.map((c) => {
              const gaps = describeGaps(pricingGaps(c.hours, c.rates));
              return (
                <li key={c.id}>
                  <Link href={`/owner/courts/${c.id}`} className="flex items-center justify-between gap-3 p-4 hover:bg-primary-light/40">
                    <div className="min-w-0 space-y-1">
                      <p className="font-semibold">{c.name}</p>
                      <div className="flex flex-wrap gap-1.5">
                        <Badge>{c.is_indoor ? "Indoor" : "Outdoor"}</Badge>
                        {c.has_lights && <Badge>Lights</Badge>}
                        {isOpen24x7(c.hours) && <Badge tone="accent">24/7</Badge>}
                        {c.hours.length === 0 && <Badge tone="warning">No hours yet</Badge>}
                        {gaps.length > 0 && <Badge tone="warning">Rates missing</Badge>}
                        {!c.bookable_until && <Badge tone="warning">Not open for booking</Badge>}
                      </div>
                    </div>
                    {c.is_active ? <Badge tone="success">Active</Badge> : <Badge>Inactive</Badge>}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
        <div className="rounded-xl bg-background p-4">
          <p className="mb-3 text-sm font-semibold">Add a court</p>
          <AddCourtForm venueId={venue.id} suggestedName={`Court ${courts.length + 1}`} />
        </div>
      </EditorSection>

      <EditorSection
        id="schedule"
        title="Hours & rates"
        description="Set them once for the whole venue. Saving applies them to every court."
      >
        {courts.length === 0 ? (
          <p className="text-sm text-muted">Add a court first, then set your hours and rates here.</p>
        ) : (
          <>
            {schedule.scheduleMixed && (
              <Alert tone="warning">
                Your courts currently have different hours or rates. Below are{" "}
                {courts.find((c) => c.hours === schedule.hours)?.name ?? "the first court"}&apos;s. Saving gives every
                court the same hours and rates.
              </Alert>
            )}
            <ScheduleEditor
              venueId={venue.id}
              isActive={activeCourts.length > 0}
              initialHours={schedule.hours}
              initialRates={schedule.rates}
            />
          </>
        )}
      </EditorSection>

      <EditorSection id="window" title="Booking window">
        {courts.length === 0 ? (
          <p className="text-sm text-muted">Add a court first, then choose how far ahead players can book.</p>
        ) : (
          <BookableUntilForm venueId={venue.id} value={schedule.bookableUntil} mixed={schedule.windowMixed} />
        )}
      </EditorSection>

      <EditorSection id="photos" title="Photos">
        <PhotoManager venueId={venue.id} photos={photos.map((p) => ({ id: p.id, path: p.path }))} />
      </EditorSection>

      <EditorSection id="details" title="Details & map">
        <VenueDetailsForm venue={venue} />
      </EditorSection>

      <EditorSection id="payment" title="Payment details">
        <PaymentForm
          venueId={venue.id}
          qrUrl={qrUrl}
          defaults={{
            gcash_name: venue.gcash_name ?? "",
            gcash_number: venue.gcash_number ?? "",
            qr_image_path: venue.qr_image_path ?? "",
          }}
        />
      </EditorSection>

      <EditorSection id="policy" title="Cancellation policy">
        <PolicyForm
          venueId={venue.id}
          defaults={{ cutoff: venue.cancellation_cutoff_hours, note: venue.cancellation_policy_note ?? "" }}
        />
      </EditorSection>

      {sheetAccount && (
        <EditorSection id="sheet" title="Google Sheet" description="Bring in the reservations you already keep in a spreadsheet.">
          <SheetSync venueId={venue.id} link={sheetLink} serviceEmail={sheetAccount.client_email} />
        </EditorSection>
      )}
    </div>
  );
}

export default function OwnerVenuePage(props: PageProps<"/owner/venues/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <OwnerVenuePageContent {...props} />
    </Suspense>
  );
}
