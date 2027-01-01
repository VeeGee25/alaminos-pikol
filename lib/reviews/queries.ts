import "server-only";

import { createClient } from "@/lib/supabase/server";
import { createPublicClient } from "@/lib/supabase/public";
import type { Database } from "@/lib/supabase/database.types";

type Tables = Database["public"]["Tables"];
export type ReviewRow = Tables["reviews"]["Row"];
export type PublicReview = Database["public"]["Functions"]["get_venue_reviews"]["Returns"][number];

/** A venue's visible reviews, newest first (public; authors by first name). */
export async function getVenueReviews(venueId: string, limit = 20): Promise<PublicReview[]> {
  const supabase = createPublicClient();
  const all: PublicReview[] = [];
  // The database hands out at most 50 at a time.
  while (all.length < limit) {
    const take = Math.min(50, limit - all.length);
    const { data, error } = await supabase.rpc("get_venue_reviews", { p_venue_id: venueId, p_limit: take, p_offset: all.length });
    if (error) throw error;
    all.push(...(data ?? []));
    if ((data?.length ?? 0) < take) break;
  }
  return all;
}

export async function getVenueRating(venueId: string): Promise<{ avg: number | null; count: number }> {
  const supabase = createPublicClient();
  const { data, error } = await supabase.rpc("venue_rating", { p_venue_id: venueId });
  if (error) throw error;
  const row = data?.[0];
  return { avg: row?.avg_rating ?? null, count: row?.review_count ?? 0 };
}

/** Ratings for many venues at once (for search results). */
export async function getVenueRatings(venueIds: string[]): Promise<Map<string, { avg: number | null; count: number }>> {
  const map = new Map<string, { avg: number | null; count: number }>();
  if (venueIds.length === 0) return map;
  const supabase = createPublicClient();
  const { data, error } = await supabase.from("venue_summaries").select("id, avg_rating, review_count").in("id", venueIds);
  if (error) throw error;
  for (const r of data ?? []) {
    if (r.id) map.set(r.id, { avg: r.avg_rating === null ? null : Number(r.avg_rating), count: r.review_count ?? 0 });
  }
  return map;
}

/** The user's review of one venue (their latest), if they wrote one. */
export async function getMyReviewForVenue(venueId: string, userId: string): Promise<ReviewRow | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("reviews")
    .select("*")
    .eq("venue_id", venueId)
    .eq("author_id", userId)
    .order("created_at", { ascending: false })
    .order("id")
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data;
}

const OWNER_SELECT =
  "*, venue:venues!inner(id, name, slug, owner_id), author:profiles!reviews_author_id_fkey(full_name), booking:bookings(id, starts_at, ends_at, court:courts!inner(name))" as const;

export type OwnerReview = ReviewRow & {
  venue: { id: string; name: string; slug: string; owner_id: string };
  author: { full_name: string | null } | null;
  booking: { id: string; starts_at: string; ends_at: string; court: { name: string } } | null;
};

export type OwnerReviewTab = "needs_reply" | "all";

/** Reviews of the owner's venues, newest first. */
export async function getOwnerReviews(
  ownerId: string,
  tab: OwnerReviewTab = "all",
  limit = 100,
  filter: { venueId?: string; rating?: number } = {},
): Promise<OwnerReview[]> {
  const supabase = await createClient();
  let query = supabase
    .from("reviews")
    .select(OWNER_SELECT)
    .eq("venue.owner_id", ownerId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (tab === "needs_reply") query = query.is("owner_reply", null).eq("is_hidden", false);
  if (filter.venueId) query = query.eq("venue_id", filter.venueId);
  if (filter.rating) query = query.eq("rating", filter.rating);
  const { data, error } = await query;
  if (error) throw error;
  return nameAuthors(supabase, data as unknown as OwnerReview[]);
}

/**
 * Owners may only read the profiles of people who booked with them. Anyone else
 * gets the first name the public venue page already shows.
 */
async function nameAuthors(supabase: Awaited<ReturnType<typeof createClient>>, reviews: OwnerReview[]) {
  const unnamed = reviews.filter((r) => !r.author && !r.is_hidden);
  const names = new Map<string, string>();
  for (const venueId of new Set(unnamed.map((r) => r.venue_id))) {
    const wanted = unnamed.filter((r) => r.venue_id === venueId);
    for (let offset = 0; wanted.some((r) => !names.has(r.id)); offset += 50) {
      const { data, error } = await supabase.rpc("get_venue_reviews", { p_venue_id: venueId, p_limit: 50, p_offset: offset });
      if (error) break;
      for (const row of data) if (row.author_first_name) names.set(row.id, row.author_first_name);
      if (data.length < 50) break;
    }
  }
  return reviews.map((r) => (!r.author && names.has(r.id) ? { ...r, author: { full_name: names.get(r.id)! } } : r));
}

/** Count of the owner's visible reviews with no reply yet. */
export async function countUnreplied(ownerId: string): Promise<number> {
  const supabase = await createClient();
  const { count, error } = await supabase
    .from("reviews")
    .select("id, venue:venues!inner(owner_id)", { count: "exact", head: true })
    .eq("venue.owner_id", ownerId)
    .is("owner_reply", null)
    .eq("is_hidden", false);
  if (error) throw error;
  return count ?? 0;
}

export type AdminReview = ReviewRow & {
  venue: { id: string; name: string; slug: string };
  author: { full_name: string | null } | null;
};

/** Every review, newest first, for moderation (admins only, via RLS). */
export async function getAdminReviews(filter: "all" | "hidden" | "low", limit = 100): Promise<AdminReview[]> {
  const supabase = await createClient();
  let query = supabase
    .from("reviews")
    .select("*, venue:venues!inner(id, name, slug), author:profiles!reviews_author_id_fkey(full_name)")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (filter === "hidden") query = query.eq("is_hidden", true);
  if (filter === "low") query = query.lte("rating", 2);
  const { data, error } = await query;
  if (error) throw error;
  return data as unknown as AdminReview[];
}
