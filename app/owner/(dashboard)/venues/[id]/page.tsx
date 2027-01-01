import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/auth/RoleGate";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { AddCourtForm } from "@/components/owner/AddCourtForm";
import { CopyBookingLink } from "@/components/owner/CopyBookingLink";
import { BookableUntilForm } from "@/components/owner/CourtForms";
import { CourtRow } from "@/components/owner/CourtRow";
import { EditorSection } from "@/components/owner/EditorSection";
import { PaymentForm } from "@/components/owner/PaymentForm";
import { PhotoManager } from "@/components/owner/PhotoManager";
import { PolicyForm } from "@/components/owner/PolicyForm";
import { PublishCard, type ChecklistItem } from "@/components/owner/PublishCard";
import { UnsavedGuard } from "@/components/owner/UnsavedGuard";
import { ScheduleEditor } from "@/components/owner/ScheduleEditor";
import { SheetSync } from "@/components/owner/SheetSync";
import { VenueDetailsForm } from "@/components/owner/VenueDetailsForm";
import { VenueStatusBadge } from "@/components/owner/VenueStatusBadge";
import { Icon, type IconName } from "@/components/layout/Icon";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { LinkButton } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { requireRole } from "@/lib/auth/guards";
import { describeGaps, groupRates, isOpen24x7, pricingGaps, venueSchedule } from "@/lib/schedule";
import { serviceAccount } from "@/lib/sheets/google";
import { ADMIN_SHEET_EMAIL } from "@/lib/sheets/prompt";
import { getSheetLink } from "@/lib/sheets/queries";
import { formatManila, manilaDateString } from "@/lib/time";
import { formatPhMobile } from "@/lib/validators/profile";
import { cutoffLabel } from "@/lib/venues/constants";
import { getOwnerVenue } from "@/lib/venues/queries";

export const metadata: Metadata = { title: "Edit venue" };

async function OwnerVenuePageContent({ params, searchParams }: PageProps<"/owner/venues/[id]">) {
  const { id } = await params;
  const { created, section: wanted } = await searchParams;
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
  const today = manilaDateString(new Date());
  const windowOpen = (activeCourts.length > 0 ? activeCourts : courts).some((c) => !!c.bookable_until && c.bookable_until >= today);
  const link = (key: string) => `/owner/venues/${venue.id}?section=${key}`;
  const checklist: ChecklistItem[] = [
    { label: "Pin the venue on the map", done: venue.lat !== null && venue.lng !== null, required: true, href: link("details") },
    { label: "Add a court", done: courts.length > 0, required: true, booking: true, href: link("courts") },
    {
      label: "Set opening hours and rates",
      done: schedule.hours.length > 0 && scheduleGaps.length === 0,
      required: true,
      booking: true,
      href: link("schedule"),
    },
    { label: "Open bookings (booking window)", done: windowOpen, required: false, booking: true, href: link("window") },
    { label: "Activate at least one court", done: activeCourts.length > 0, required: true, booking: true, href: link("courts") },
    { label: "Add GCash payment details", done: !!(venue.gcash_number || venue.qr_image_path), required: false, href: link("payment") },
    { label: "Add at least one photo", done: photos.length > 0, required: false, href: link("photos") },
  ];

  const live = venue.is_published && !venue.is_suspended;

  // One row per area on the overview; `warn` marks what stops bookings.
  const prices = groupRates(schedule.rates).map((r) => r.rate);
  const low = Math.min(...prices);
  const high = Math.max(...prices);
  const priceText = prices.length === 0 ? "" : low === high ? `₱${low} an hour` : `₱${low}–₱${high} an hour`;
  const rows: Array<{ key: string; icon: IconName; label: string; status: string; warn?: boolean }> = [
    {
      key: "courts",
      icon: "court",
      label: "Courts",
      status: courts.length === 0 ? "None yet" : `${activeCourts.length} of ${courts.length} active`,
      warn: activeCourts.length === 0,
    },
    {
      key: "schedule",
      icon: "clock",
      label: "Hours & rates",
      status:
        schedule.hours.length === 0
          ? "Not set"
          : scheduleGaps.length > 0
            ? "Some open hours have no rate"
            : [isOpen24x7(schedule.hours) ? "Open 24/7" : "Hours set", priceText].filter(Boolean).join(" · "),
      warn: schedule.hours.length === 0 || scheduleGaps.length > 0,
    },
    {
      key: "window",
      icon: "calendar",
      label: "Booking window",
      status: !schedule.bookableUntil
        ? "Not set"
        : schedule.bookableUntil < today
          ? "Ended. Players can't book"
          : `Until ${formatManila(`${schedule.bookableUntil}T12:00:00+08:00`, "MMM d, yyyy")}`,
      warn: !windowOpen,
    },
    { key: "photos", icon: "image", label: "Photos", status: photos.length === 0 ? "None yet" : `${photos.length} added` },
    { key: "details", icon: "pin", label: "Details & map", status: venue.barangay },
    {
      key: "payment",
      icon: "wallet",
      label: "Payment",
      status: venue.gcash_number ? `GCash ${formatPhMobile(venue.gcash_number)}` : venue.qr_image_path ? "GCash QR added" : "No GCash details",
    },
    { key: "policy", icon: "shield", label: "Cancellation policy", status: cutoffLabel(venue.cancellation_cutoff_hours) },
    ...(sheetAccount
      ? [{ key: "sheet", icon: "layers" as const, label: "Google Sheet", status: sheetLink ? "Linked" : "Not linked" }]
      : []),
  ];
  const section = rows.find((r) => r.key === wanted)?.key;

  if (!section) {
    return (
      <div className="space-y-5">
        <div className="space-y-2">
          <Link href="/owner/venues" className="inline-flex min-h-11 items-center text-sm font-medium text-primary hover:underline">
            ← Venues
          </Link>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl font-bold">{venue.name}</h1>
              <VenueStatusBadge published={venue.is_published} suspended={venue.is_suspended} />
            </div>
            {live && (
              <div className="flex flex-wrap items-center gap-3">
                <LinkButton href={`/venues/${venue.slug}`} variant="secondary">
                  <Icon name="eye" className="h-4 w-4" />
                  View venue
                </LinkButton>
                <CopyBookingLink path={`/venues/${venue.slug}`} />
              </div>
            )}
          </div>
        </div>

        {created === "1" && (
          <Alert tone="success">Venue created. Next, add your courts, then set the venue&apos;s hours, rates and booking window.</Alert>
        )}

        <section aria-labelledby="publish-title">
          <Card className="p-3">
            <PublishCard venueId={venue.id} published={venue.is_published} suspended={venue.is_suspended} checklist={checklist} />
          </Card>
        </section>

        <Card className="p-2">
          <ul className="divide-y divide-border">
            {rows.map((r) => (
              <li key={r.key}>
                <Link href={link(r.key)} className="flex min-h-16 items-center gap-3 rounded-xl px-3 py-2 hover:bg-primary-light">
                  <Icon name={r.icon} className="h-5 w-5 shrink-0 text-primary" />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{r.label}</span>
                    <span className={r.warn ? "block text-sm text-pending" : "block text-sm text-muted"}>{r.status}</span>
                  </span>
                  <Icon name="chevronRight" className="h-5 w-5 shrink-0 text-muted" />
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <Link href={`/owner/venues/${venue.id}`} className="inline-flex min-h-11 items-center text-sm font-medium text-primary hover:underline">
        ← {venue.name}
      </Link>
      <h1 className="sr-only">{venue.name}</h1>
      <UnsavedGuard />

      {section === "courts" && (
        <EditorSection
          id="courts"
          icon="court"
          title="Courts"
          description="Every court follows the venue's hours, rates and booking window. A new court copies them and goes live with the others."
        >
          {courts.length > 0 && (
            <ul className="space-y-2">
              {courts.map((c) => {
                const gaps = describeGaps(pricingGaps(c.hours, c.rates));
                const problems = [
                  ...(c.hours.length === 0 ? ["Set the venue's opening hours."] : []),
                  ...(gaps.length > 0
                    ? [`Add venue rates for every open hour (missing: ${gaps.slice(0, 3).join(", ")}${gaps.length > 3 ? "…" : ""}).`]
                    : []),
                ];
                return (
                  <CourtRow key={c.id} court={c} venueId={venue.id} problems={problems}>
                    {c.is_active ? <Badge tone="success">Active</Badge> : <Badge>Inactive</Badge>}
                    <Badge>{c.is_indoor ? "Indoor" : "Outdoor"}</Badge>
                    {c.has_lights && <Badge>Lights</Badge>}
                    {c.surface && <Badge>{c.surface}</Badge>}
                    {isOpen24x7(c.hours) && <Badge tone="accent">24/7</Badge>}
                    {c.hours.length === 0 && <Badge tone="warning">No hours yet</Badge>}
                    {gaps.length > 0 && <Badge tone="warning">Rates missing</Badge>}
                    {!c.bookable_until && <Badge tone="warning">Not open for booking</Badge>}
                  </CourtRow>
                );
              })}
            </ul>
          )}
          <AddCourtForm venueId={venue.id} suggestedName={`Court ${courts.length + 1}`} />
        </EditorSection>
      )}

      {section === "window" && (
        <div data-venue-save="">
          <EditorSection id="window" icon="calendar" title="Booking window" description="Set how far ahead players can book.">
            {courts.length === 0 ? (
              <p className="text-sm text-muted">Add a court first, then choose how far ahead players can book.</p>
            ) : (
              <BookableUntilForm venueId={venue.id} value={schedule.bookableUntil} mixed={schedule.windowMixed} />
            )}
          </EditorSection>
        </div>
      )}

      {section === "schedule" && (
        <EditorSection
          id="schedule"
          icon="clock"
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
      )}

      {section === "photos" && (
        <EditorSection
          id="photos"
          icon="image"
          title="Photos"
          description="Showcase your venue with clear, appealing photos."
        >
          <PhotoManager venueId={venue.id} photos={photos.map((p) => ({ id: p.id, path: p.path }))} />
        </EditorSection>
      )}

      {section === "details" && (
        <div data-venue-save="">
          <EditorSection
            id="details"
            icon="pin"
            title="Details & location"
            description="Update the venue's basic information, map location and amenities."
          >
            <VenueDetailsForm venue={venue} />
          </EditorSection>
        </div>
      )}

      {section === "payment" && (
        <div data-venue-save="">
          <EditorSection id="payment" icon="wallet" title="Payment details">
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
        </div>
      )}

      {section === "policy" && (
        <div data-venue-save="">
          <EditorSection id="policy" icon="shield" title="Cancellation policy">
            <PolicyForm
              venueId={venue.id}
              defaults={{ cutoff: venue.cancellation_cutoff_hours, note: venue.cancellation_policy_note ?? "" }}
            />
          </EditorSection>
        </div>
      )}

      {section === "sheet" && sheetAccount && (
        <EditorSection id="sheet" icon="layers" title="Google Sheet" description="Bring in the reservations you already keep in a spreadsheet.">
          <SheetSync venueId={venue.id} link={sheetLink} serviceEmail={sheetAccount.client_email} helperEmail={ADMIN_SHEET_EMAIL} />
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
