import "server-only";

import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { createPublicClient } from "@/lib/supabase/public";
import type { Database } from "@/lib/supabase/database.types";
import type { StoredRange, StoredRate } from "@/lib/schedule";
import { BUCKETS } from "@/lib/storage";
import { sortResults, type SearchParams } from "@/lib/search";
import { getVenueRatings } from "@/lib/reviews/queries";
import { toCells, type WeekCell } from "@/lib/bookings/week";
import { addDaysToDateString, startOfManilaWeek } from "@/lib/time";

type Tables = Database["public"]["Tables"];
export type VenueRow = Tables["venues"]["Row"];
export type CourtRow = Tables["courts"]["Row"];
export type VenuePhotoRow = Tables["venue_photos"]["Row"];
export type VenueSummary = Database["public"]["Views"]["venue_summaries"]["Row"];
export type OwnerApplicationRow = Tables["owner_applications"]["Row"];

/** Venue columns the public may read (payment details are for signed-in users). */
export const PUBLIC_VENUE_COLUMNS =
  "id, name, slug, description, address, barangay, lat, lng, contact_number, amenities, cancellation_cutoff_hours, cancellation_policy_note" as const;

export type PublicVenue = Pick<
  VenueRow,
  | "id"
  | "name"
  | "slug"
  | "description"
  | "address"
  | "barangay"
  | "lat"
  | "lng"
  | "contact_number"
  | "amenities"
  | "cancellation_cutoff_hours"
  | "cancellation_policy_note"
>;

export interface CourtSchedule {
  hours: StoredRange[];
  rates: StoredRate[];
}

/** "06:00:00" / "24:00:00" → 6 / 24 */
function hourOf(time: string): number {
  return Number(time.slice(0, 2));
}

type HoursRow = { court_id: string; weekday: number; start_time: string; end_time: string };
type RatesRow = HoursRow & { hourly_rate: number; label: string | null };

function groupSchedules(courtIds: string[], hours: HoursRow[], rates: RatesRow[]): Map<string, CourtSchedule> {
  const map = new Map<string, CourtSchedule>(courtIds.map((id) => [id, { hours: [], rates: [] }]));
  for (const h of hours) {
    map.get(h.court_id)?.hours.push({ weekday: h.weekday, start: hourOf(h.start_time), end: hourOf(h.end_time) });
  }
  for (const r of rates) {
    map.get(r.court_id)?.rates.push({
      weekday: r.weekday,
      start: hourOf(r.start_time),
      end: hourOf(r.end_time),
      rate: Number(r.hourly_rate),
      label: r.label,
    });
  }
  return map;
}

type Client = ReturnType<typeof createPublicClient> | Awaited<ReturnType<typeof createClient>>;

async function loadSchedules(supabase: Client, courtIds: string[]): Promise<Map<string, CourtSchedule>> {
  if (courtIds.length === 0) return new Map();
  const [hours, rates] = await Promise.all([
    supabase.from("court_open_hours").select("court_id, weekday, start_time, end_time").in("court_id", courtIds).order("weekday").order("start_time"),
    supabase
      .from("court_rate_rules")
      .select("court_id, weekday, start_time, end_time, hourly_rate, label")
      .in("court_id", courtIds)
      .order("weekday")
      .order("start_time"),
  ]);
  if (hours.error) throw hours.error;
  if (rates.error) throw rates.error;
  return groupSchedules(courtIds, hours.data, rates.data);
}

// ---------------------------------------------------------------------------
// Public
// ---------------------------------------------------------------------------

export async function getVenueSummaries(limit?: number): Promise<VenueSummary[]> {
  const supabase = createPublicClient();
  let query = supabase.from("venue_summaries").select("*").order("name");
  if (limit) query = query.limit(limit);
  const { data, error } = await query;
  if (error) throw error;
  return data;
}

export interface PublicVenueDetail {
  venue: PublicVenue;
  photos: VenuePhotoRow[];
  courts: Array<CourtRow & CourtSchedule>;
}

/** Cached per request so metadata and the page share one fetch. */
export const getPublicVenue = cache(async (slug: string): Promise<PublicVenueDetail | null> => {
  const supabase = createPublicClient();
  const { data: venue, error } = await supabase
    .from("venues")
    .select(PUBLIC_VENUE_COLUMNS)
    .eq("slug", slug)
    .maybeSingle();
  if (error) throw error;
  if (!venue) return null;

  const [photos, courts] = await Promise.all([
    supabase.from("venue_photos").select("*").eq("venue_id", venue.id).order("sort_order").order("created_at"),
    supabase.from("courts").select("*").eq("venue_id", venue.id).eq("is_active", true).order("name"),
  ]);
  if (photos.error) throw photos.error;
  if (courts.error) throw courts.error;

  const schedules = await loadSchedules(
    supabase,
    courts.data.map((c) => c.id),
  );
  return {
    venue,
    photos: photos.data,
    courts: courts.data.map((c) => ({ ...c, ...(schedules.get(c.id) ?? { hours: [], rates: [] }) })),
  };
});

// ---------------------------------------------------------------------------
// Owner (uses the signed-in session; RLS limits rows to the owner's own)
// ---------------------------------------------------------------------------

export type OwnerVenueListItem = Pick<
  VenueRow,
  "id" | "name" | "slug" | "barangay" | "is_published" | "is_suspended" | "updated_at"
> & { court_count: number; active_court_count: number };

export async function getOwnerVenues(ownerId: string): Promise<OwnerVenueListItem[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("venues")
    .select("id, name, slug, barangay, is_published, is_suspended, updated_at, courts(id, is_active)")
    .eq("owner_id", ownerId)
    .is("deleted_at", null)
    .order("created_at");
  if (error) throw error;
  return data.map(({ courts, ...v }) => ({
    ...v,
    court_count: courts.length,
    active_court_count: courts.filter((c) => c.is_active).length,
  }));
}

export interface OwnerVenueDetail {
  venue: VenueRow;
  photos: VenuePhotoRow[];
  courts: Array<CourtRow & CourtSchedule>;
  qrUrl: string | null;
}

export async function getOwnerVenue(venueId: string, ownerId: string): Promise<OwnerVenueDetail | null> {
  const supabase = await createClient();
  const { data: venue, error } = await supabase
    .from("venues")
    .select("*")
    .eq("id", venueId)
    .eq("owner_id", ownerId)
    .is("deleted_at", null)
    .maybeSingle();
  if (error) throw error;
  if (!venue) return null;

  const [photos, courts] = await Promise.all([
    supabase.from("venue_photos").select("*").eq("venue_id", venue.id).order("sort_order").order("created_at"),
    supabase.from("courts").select("*").eq("venue_id", venue.id).order("created_at"),
  ]);
  if (photos.error) throw photos.error;
  if (courts.error) throw courts.error;

  const schedules = await loadSchedules(
    supabase,
    courts.data.map((c) => c.id),
  );

  let qrUrl: string | null = null;
  if (venue.qr_image_path) {
    const { data } = await supabase.storage.from(BUCKETS.paymentQr).createSignedUrl(venue.qr_image_path, 3600);
    qrUrl = data?.signedUrl ?? null;
  }

  return {
    venue,
    photos: photos.data,
    courts: courts.data.map((c) => ({ ...c, ...(schedules.get(c.id) ?? { hours: [], rates: [] }) })),
    qrUrl,
  };
}

export interface OwnerCourtDetail {
  court: CourtRow & CourtSchedule;
  venue: Pick<VenueRow, "id" | "name" | "slug" | "is_published">;
}

export async function getOwnerCourt(courtId: string, ownerId: string): Promise<OwnerCourtDetail | null> {
  const supabase = await createClient();
  const { data: court, error } = await supabase
    .from("courts")
    .select("*, venues!inner(id, name, slug, is_published, owner_id)")
    .eq("id", courtId)
    .eq("venues.owner_id", ownerId)
    .maybeSingle();
  if (error) throw error;
  if (!court) return null;

  const { venues: venue, ...courtRow } = court;
  const schedules = await loadSchedules(supabase, [court.id]);

  return {
    court: { ...courtRow, ...(schedules.get(court.id) ?? { hours: [], rates: [] }) },
    venue: { id: venue.id, name: venue.name, slug: venue.slug, is_published: venue.is_published },
  };
}

// ---------------------------------------------------------------------------
// Owner applications
// ---------------------------------------------------------------------------

export async function getMyLatestApplication(userId: string): Promise<OwnerApplicationRow | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("owner_applications")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export type ApplicationWithApplicant = OwnerApplicationRow & {
  applicant: { full_name: string | null; mobile_number: string | null } | null;
  documentUrl: string | null;
};

export async function getApplicationsForAdmin(): Promise<ApplicationWithApplicant[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("owner_applications")
    .select("*, applicant:profiles!owner_applications_user_id_fkey(full_name, mobile_number)")
    .order("status")
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) throw error;

  return Promise.all(
    data.map(async (a) => {
      let documentUrl: string | null = null;
      if (a.document_path) {
        const { data: signed } = await supabase.storage.from(BUCKETS.ownerDocuments).createSignedUrl(a.document_path, 600);
        documentUrl = signed?.signedUrl ?? null;
      }
      return { ...a, documentUrl };
    }),
  );
}

// ---------------------------------------------------------------------------
// Search
// ---------------------------------------------------------------------------

export type CourtSearchResult = Database["public"]["Functions"]["search_available_courts"]["Returns"][number] & {
  avg_rating: number | null;
  review_count: number;
};

/** Courts free for the whole range (see search_available_courts). */
export async function searchCourts(p: SearchParams): Promise<CourtSearchResult[]> {
  const supabase = createPublicClient();
  const { data, error } = await supabase.rpc("search_available_courts", {
    p_date: p.date,
    p_start_hour: p.start,
    p_hours: p.hours,
    p_indoor: p.setting === "any" ? undefined : p.setting === "indoor",
    p_lights: p.lights || undefined,
    p_max_total: p.max ?? undefined,
    p_venue_id: p.venue ?? undefined,
  });
  if (error) throw error;
  const ratings = await getVenueRatings([...new Set(data.map((r) => r.venue_id))]);
  return sortResults(
    data.map((r) => ({
      ...r,
      total: Number(r.total),
      avg_rating: ratings.get(r.venue_id)?.avg ?? null,
      review_count: ratings.get(r.venue_id)?.count ?? 0,
    })),
    p.sort,
  );
}

export interface CourtDay {
  court_id: string;
  court_name: string;
  is_indoor: boolean;
  has_lights: boolean;
  surface: string | null;
  venue_id: string;
  venue_name: string;
  venue_slug: string;
  barangay: string;
  cover_path: string | null;
  avg_rating: number | null;
  review_count: number;
  /** All 24 hours of the searched day. */
  cells: WeekCell[];
  /** The next day's first hours, when the searched time runs past midnight. */
  overnight: WeekCell[];
  freeCount: number;
  /** Cheapest free hour; the sort key. */
  total: number;
}

/** Every court that has a free hour on p.date, with its hours for that day. */
export async function searchCourtDays(p: SearchParams): Promise<CourtDay[]> {
  const supabase = createPublicClient();
  const [summaries, courts] = await Promise.all([
    getVenueSummaries(),
    supabase.from("courts").select("id, name, is_indoor, has_lights, surface, venue_id").eq("is_active", true),
  ]);
  if (courts.error) throw courts.error;
  const venues = new Map(summaries.flatMap((v) => (v.id ? [[v.id, v] as const] : [])));
  const weekStart = startOfManilaWeek(p.date);
  const wanted = courts.data.filter(
    (c) =>
      venues.has(c.venue_id) &&
      (!p.venue || c.venue_id === p.venue) &&
      (p.setting === "any" || c.is_indoor === (p.setting === "indoor")) &&
      (!p.lights || c.has_lights),
  );
  const past24 = p.start + p.hours - 24;
  const nextDate = addDaysToDateString(p.date, 1);
  const nextWeek = startOfManilaWeek(nextDate);
  const rows = await Promise.all(
    wanted.map(async (c) => {
      const week = async (start: string) => {
        const { data, error } = await supabase.rpc("get_court_week", { p_court_id: c.id, p_week_start: start });
        if (error) throw error;
        return toCells(data);
      };
      const all = await week(weekStart);
      const cells = all.filter((x) => x.day === p.date);
      // Sunday night runs into the next week's schedule.
      const after = past24 > 0 && nextWeek !== weekStart ? await week(nextWeek) : all;
      const overnight = past24 > 0 ? after.filter((x) => x.day === nextDate).slice(0, past24) : [];
      const free = cells.filter((x) => x.state === "available" && (p.max === null || (x.rate ?? 0) <= p.max));
      if (free.length === 0) return [];
      const v = venues.get(c.venue_id)!;
      return [
        {
          court_id: c.id,
          court_name: c.name,
          is_indoor: c.is_indoor,
          has_lights: c.has_lights,
          surface: c.surface,
          venue_id: c.venue_id,
          venue_name: v.name ?? "",
          venue_slug: v.slug ?? "",
          barangay: v.barangay ?? "",
          cover_path: v.cover_path ?? null,
          avg_rating: v.avg_rating === null ? null : Number(v.avg_rating),
          review_count: v.review_count ?? 0,
          cells,
          overnight,
          freeCount: free.length,
          total: Math.min(...free.map((x) => x.rate ?? 0)),
        },
      ];
    }),
  );
  return sortResults(rows.flat(), p.sort);
}
