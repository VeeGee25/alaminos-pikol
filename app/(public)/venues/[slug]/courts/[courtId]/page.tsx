import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { LinkButton } from "@/components/ui/Button";
import { Icon } from "@/components/layout/Icon";
import { cancellationPolicyText, directionsUrl } from "@/lib/venues/constants";
import { formatPhMobile } from "@/lib/validators/profile";
import { HoursTable, RateList } from "@/components/venues/CourtSchedule";
import { isOpen24x7 } from "@/lib/schedule";
import { CourtCalendar } from "@/components/booking/CourtCalendar";
import { getPublicVenue } from "@/lib/venues/queries";

type Props = PageProps<"/venues/[slug]/courts/[courtId]">;

async function load(params: Props["params"]) {
  const { slug, courtId } = await params;
  const detail = await getPublicVenue(slug);
  const court = detail?.courts.find((c) => c.id === courtId);
  return detail && court ? { venue: detail.venue, court } : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const data = await load(params);
  if (!data) return { title: "Court not found" };
  return { title: `${data.court.name} · ${data.venue.name}` };
}

async function CourtDetail({ params, searchParams }: Props) {
  const data = await load(params);
  const { start, hours, date } = await searchParams;
  const initialDate = typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null;
  const initialStart = typeof start === "string" && !Number.isNaN(Date.parse(start)) ? start : null;
  const initialHours = typeof hours === "string" && /^([1-9]|1[0-2])$/.test(hours) ? Number(hours) : null;
  if (!data) notFound();
  const { venue, court } = data;

  return (
    <article className="space-y-6">
      <div className="space-y-2">
        <Link href={`/venues/${venue.slug}?court=${court.id}`} className="inline-flex min-h-11 items-center text-sm font-medium text-primary hover:underline">
          ← {venue.name}
        </Link>
        <h1 className="text-2xl font-bold break-words">{court.name}</h1>
        <div className="flex flex-wrap gap-1.5">
          <Badge>{court.is_indoor ? "Indoor" : "Outdoor"}</Badge>
          {court.has_lights && <Badge>Lights</Badge>}
          {court.surface && <Badge>{court.surface}</Badge>}
          {isOpen24x7(court.hours) && <Badge tone="accent">Open 24/7</Badge>}
        </div>
      </div>

      <CourtCalendar
        courtId={court.id}
        courtName={court.name}
        venueName={venue.name}
        returnPath={`/venues/${venue.slug}/courts/${court.id}`}
        bookableUntil={court.bookable_until}
        cutoffHours={venue.cancellation_cutoff_hours}
        policyNote={venue.cancellation_policy_note}
        contactNumber={venue.contact_number}
        initialStart={initialStart}
        initialDate={initialDate}
        initialHours={initialHours}
      />

      <Card className="space-y-2 text-sm">
        <h2 className="text-lg font-semibold">Before you book</h2>
        <p className="text-muted">{[venue.address, venue.barangay].filter(Boolean).join(", ")}</p>
        <p className="text-pretty">Pay after you play: GCash or cash at the venue.</p>
        <p className="text-pretty">{cancellationPolicyText(venue.cancellation_cutoff_hours)}</p>
        {venue.cancellation_policy_note && <p className="whitespace-pre-line text-muted">{venue.cancellation_policy_note}</p>}
        <div className="flex flex-wrap gap-3 pt-1">
          {venue.contact_number && (
            <LinkButton external href={`tel:${venue.contact_number}`} variant="secondary">
              <Icon name="phone" className="h-4 w-4" />
              Call {formatPhMobile(venue.contact_number)}
            </LinkButton>
          )}
          {venue.lat !== null && venue.lng !== null && (
            <LinkButton external href={directionsUrl(venue.lat, venue.lng)} target="_blank" rel="noreferrer" variant="secondary">
              <Icon name="navigate" className="h-4 w-4" />
              Get directions
            </LinkButton>
          )}
        </div>
      </Card>

      <div className="grid gap-5 md:grid-cols-2">
        <Card>
          <h2 className="mb-3 text-lg font-semibold">Rates</h2>
          <RateList rates={court.rates} />
          <p className="mt-3 text-xs text-pretty text-muted">Bookings are charged hour by hour at the rate for each hour.</p>
        </Card>
        <Card>
          <h2 className="mb-3 text-lg font-semibold">Opening hours</h2>
          <HoursTable hours={court.hours} />
        </Card>
      </div>
    </article>
  );
}

export default function CourtPage(props: Props) {
  return (
    <Suspense fallback={<div aria-hidden="true" className="h-96 motion-safe:animate-pulse rounded-card bg-border/40" />}>
      <CourtDetail {...props} />
    </Suspense>
  );
}
