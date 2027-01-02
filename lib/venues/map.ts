import { venueTags } from "@/components/venues/VenueCard";
import type { MapVenue } from "@/components/venues/VenuesMap";
import { venuePhotoUrl } from "@/lib/storage";
import { getVenueSummaries } from "@/lib/venues/queries";

/** Venues that have a location, shaped for the map. */
export async function getMapVenues(load = getVenueSummaries): Promise<MapVenue[]> {
  const summaries = await load();
  return summaries.flatMap((v) =>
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
}
