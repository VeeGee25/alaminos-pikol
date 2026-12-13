import "server-only";

import { toCells, type WeekCell, type WeekRow } from "@/lib/bookings/week";
import { getVenueRatings } from "@/lib/reviews/queries";
import { createPublicClient } from "@/lib/supabase/public";
import { manilaDateString } from "@/lib/time";
import { getVenueSummaries } from "@/lib/venues/queries";

export interface FeaturedCourt {
  court: { id: string; name: string; isIndoor: boolean; hasLights: boolean };
  venue: { name: string; slug: string };
  /** Seven days from today (Manila), from get_court_week. */
  cells: WeekCell[];
}

/**
 * The court on the home page booking card: the first active court (by name)
 * of the best-rated live venue (most reviews, then name, breaks ties). Null
 * when no venue is live or the week can't be loaded, and the card falls back
 * to its illustration.
 */
export async function getFeaturedCourt(now: Date): Promise<FeaturedCourt | null> {
  try {
    const venues = (await getVenueSummaries()).filter((v) => v.id && v.slug && v.name && (v.court_count ?? 0) > 0);
    if (venues.length === 0) return null;
    const ratings = await getVenueRatings(venues.map((v) => v.id as string));
    const score = (id: string) => ratings.get(id)?.avg ?? -1;
    const count = (id: string) => ratings.get(id)?.count ?? 0;
    const venue = [...venues].sort(
      (a, b) =>
        score(b.id as string) - score(a.id as string) ||
        count(b.id as string) - count(a.id as string) ||
        (a.name as string).localeCompare(b.name as string),
    )[0];

    const supabase = createPublicClient();
    const { data: court, error } = await supabase
      .from("courts")
      .select("id, name, is_indoor, has_lights")
      .eq("venue_id", venue.id as string)
      .eq("is_active", true)
      .order("name")
      .limit(1)
      .maybeSingle();
    if (error || !court) return null;

    const week = await supabase.rpc("get_court_week", { p_court_id: court.id, p_week_start: manilaDateString(now) });
    if (week.error) return null;

    return {
      court: { id: court.id, name: court.name, isIndoor: court.is_indoor, hasLights: court.has_lights },
      venue: { name: venue.name as string, slug: venue.slug as string },
      cells: toCells(week.data as WeekRow[]),
    };
  } catch {
    return null;
  }
}
