import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { HoursTable, RateList } from "@/components/venues/CourtSchedule";
import { WeekTimeline } from "@/components/venues/WeekTimeline";
import { isOpen24x7, rateLegend } from "@/lib/schedule";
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
  const { start, hours } = await searchParams;
  const initialStart = typeof start === "string" && !Number.isNaN(Date.parse(start)) ? start : null;
  const initialHours = typeof hours === "string" && /^([1-9]|1[0-2])$/.test(hours) ? Number(hours) : null;
  if (!data) notFound();
  const { venue, court } = data;

  return (
    <article className="space-y-6">
      <div className="space-y-2">
        <Link href={`/venues/${venue.slug}`} className="text-sm font-medium text-primary hover:underline">
          ← {venue.name}
        </Link>
        <h1 className="text-3xl font-bold">{court.name}</h1>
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
        rateLines={rateLegend(court.rates)}
        initialStart={initialStart}
        initialHours={initialHours}
      />

      <div className="grid gap-5 md:grid-cols-2">
        <Card>
          <h2 className="mb-3 text-lg font-semibold">Rates</h2>
          <RateList rates={court.rates} />
          <p className="mt-3 text-xs text-muted">Bookings are charged hour by hour at the rate for each hour.</p>
        </Card>
        <Card>
          <h2 className="mb-3 text-lg font-semibold">Opening hours</h2>
          <HoursTable hours={court.hours} />
        </Card>
      </div>

      <Card>
        <h2 className="mb-3 text-lg font-semibold">Week at a glance</h2>
        <WeekTimeline hours={court.hours} rates={court.rates} showGaps={false} />
      </Card>
    </article>
  );
}

export default function CourtPage(props: Props) {
  return (
    <Suspense fallback={<div aria-hidden="true" className="h-96 animate-pulse rounded-card bg-border/40" />}>
      <CourtDetail {...props} />
    </Suspense>
  );
}
