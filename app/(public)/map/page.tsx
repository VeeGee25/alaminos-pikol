import type { Metadata } from "next";
import { Suspense } from "react";
import { venueTags } from "@/components/venues/VenueCard";
import { VenuesMap, type MapVenue } from "@/components/venues/VenuesMap";
import { venuePhotoUrl } from "@/lib/storage";
import { getVenueSummaries } from "@/lib/venues/queries";

export const metadata: Metadata = {
  title: "Court map",
  description: "Every pickleball venue in Alaminos City on a map.",
};

async function MapContent() {
  const summaries = await getVenueSummaries();
  const venues: MapVenue[] = summaries.flatMap((v) =>
    v.id && v.slug && v.name && v.lat !== null && v.lng !== null
      ? [
          {
            id: v.id,
            name: v.name,
            slug: v.slug,
            barangay: v.barangay ?? "",
            lat: v.lat,
            lng: v.lng,
            courtCount: v.court_count ?? 0,
            minRate: v.min_rate === null ? null : Number(v.min_rate),
            coverUrl: v.cover_path ? venuePhotoUrl(v.cover_path) : null,
            tags: venueTags(v),
          },
        ]
      : [],
  );
  if (venues.length === 0) return <p className="text-muted">No venues are on the map yet. Check back soon.</p>;
  return <VenuesMap venues={venues} />;
}

export default function MapPage() {
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-3xl font-bold">Court map</h1>
        <p className="mt-1 text-muted">Every venue in Alaminos City. Tap a pin or a name to preview it.</p>
      </div>
      <Suspense fallback={<div aria-hidden="true" className="h-[60vh] min-h-80 animate-pulse rounded-card bg-border/40" />}>
        <MapContent />
      </Suspense>
    </div>
  );
}
