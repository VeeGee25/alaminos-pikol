import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { HoursTable, RateList } from "@/components/venues/CourtSchedule";
import { WeekTimeline } from "@/components/venues/WeekTimeline";
import { isOpen24x7 } from "@/lib/schedule";
import { formatManila } from "@/lib/time";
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

async function CourtDetail({ params }: { params: Props["params"] }) {
  const data = await load(params);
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

      <Card className="space-y-2 border-primary/30 bg-primary-light/40">
        <h2 className="font-semibold">Booking</h2>
        <p className="text-sm text-muted">
          {court.bookable_until
            ? `Open for booking through ${formatManila(`${court.bookable_until}T12:00:00+08:00`, "MMMM d, yyyy")}. `
            : "This court isn't taking bookings yet. "}
          The booking calendar arrives in the next update.
        </p>
      </Card>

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

export default function CourtPage({ params }: Props) {
  return (
    <Suspense fallback={<div aria-hidden="true" className="h-96 animate-pulse rounded-card bg-border/40" />}>
      <CourtDetail params={params} />
    </Suspense>
  );
}
