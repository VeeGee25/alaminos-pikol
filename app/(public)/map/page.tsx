import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { VenuesMap } from "@/components/venues/VenuesMap";
import { getMapVenues } from "@/lib/venues/map";

export const metadata: Metadata = {
  title: "Court map",
  description: "Every pickleball venue in Alaminos City on a map.",
};

async function MapContent() {
  const venues = await getMapVenues();
  if (venues.length === 0) return <p className="text-muted">No venues are on the map yet. Check back soon.</p>;
  return <VenuesMap venues={venues} />;
}

export default function MapPage() {
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-3xl font-bold">Court map</h1>
        <p className="mt-1 text-muted">Every venue in Alaminos City. Tap a pin or a name to preview it.</p>
        <Link href="/venues" className="inline-flex min-h-11 items-center text-sm font-semibold text-primary underline underline-offset-2 md:hidden">
          Browse all venues
        </Link>
      </div>
      <Suspense fallback={<div aria-hidden="true" className="h-[60vh] min-h-80 animate-pulse rounded-card bg-border/40" />}>
        <MapContent />
      </Suspense>
    </div>
  );
}
