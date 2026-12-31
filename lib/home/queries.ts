import "server-only";

import { toCells, type WeekCell, type WeekRow } from "@/lib/bookings/week";
import { getVenueRatings } from "@/lib/reviews/queries";
import { createPublicClient } from "@/lib/supabase/public";
import { manilaDateString } from "@/lib/time";

export interface CourtOption {
  id: string;
  name: string;
  isIndoor: boolean;
  hasLights: boolean;
  venueName: string;
  venueSlug: string;
}

export interface FeaturedCourts {
  /** Every bookable court at a live venue: best-rated venue first, then by name. */
  courts: CourtOption[];
  /** The first court's next seven days (Manila), so the card renders without a round trip. */
  initialCells: WeekCell[];
}

/**
 * Courts for the home page booking card. Null when no venue is live (the card
 * then shows its illustration); "error" when the data can't be loaded.
 */
export async function getFeaturedCourts(now: Date): Promise<FeaturedCourts | null | "error"> {
  try {
    const supabase = createPublicClient();
    // RLS returns only courts and venues that are public (published, not suspended).
    const { data, error } = await supabase
      .from("courts")
      .select("id, name, is_indoor, has_lights, venue:venues!inner(id, name, slug)")
      .eq("is_active", true);
    if (error) return "error";
    if (!data?.length) return null;

    const ratings = await getVenueRatings([...new Set(data.map((c) => c.venue.id))]);
    const score = (id: string) => ratings.get(id)?.avg ?? -1;
    const count = (id: string) => ratings.get(id)?.count ?? 0;
    const sorted = [...data].sort(
      (a, b) =>
        score(b.venue.id) - score(a.venue.id) ||
        count(b.venue.id) - count(a.venue.id) ||
        a.venue.name.localeCompare(b.venue.name) ||
        a.name.localeCompare(b.name, undefined, { numeric: true }),
    );

    const week = await supabase.rpc("get_court_week", { p_court_id: sorted[0].id, p_week_start: manilaDateString(now) });
    if (week.error) return "error";

    return {
      courts: sorted.map((c) => ({
        id: c.id,
        name: c.name,
        isIndoor: c.is_indoor,
        hasLights: c.has_lights,
        venueName: c.venue.name,
        venueSlug: c.venue.slug,
      })),
      initialCells: toCells(week.data as WeekRow[]),
    };
  } catch {
    return "error";
  }
}
