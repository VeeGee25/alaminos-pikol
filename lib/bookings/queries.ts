import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/database.types";
import { addDaysToDateString, manilaDateHourToUtc, manilaDateString, weekDates } from "@/lib/time";
import { ENDED_STATUSES, LIVE_STATUSES } from "./status";

export type BookingRow = Database["public"]["Tables"]["bookings"]["Row"];

const PLAYER_SELECT =
  "*, court:courts!inner(id, name, venue:venues!inner(id, name, slug, address, barangay, contact_number, cancellation_cutoff_hours, cancellation_policy_note, gcash_name, gcash_number, qr_image_path))" as const;

const OWNER_SELECT =
  "*, court:courts!inner(id, name, venue:venues!inner(id, name, slug, owner_id)), player:profiles!bookings_booked_by_fkey(full_name, mobile_number)" as const;

export type PlayerBooking = BookingRow & {
  court: {
    id: string;
    name: string;
    venue: {
      id: string;
      name: string;
      slug: string;
      address: string;
      barangay: string;
      contact_number: string | null;
      cancellation_cutoff_hours: number;
      cancellation_policy_note: string | null;
      gcash_name: string | null;
      gcash_number: string | null;
      qr_image_path: string | null;
    };
  };
};

export type OwnerBooking = BookingRow & {
  court: { id: string; name: string; venue: { id: string; name: string; slug: string; owner_id: string } };
  player: { full_name: string | null; mobile_number: string | null } | null;
};

export type PlayerTab = "upcoming" | "past" | "cancelled";
export type OwnerTab = "requests" | "upcoming" | "past" | "cancelled";

// ---------------------------------------------------------------------------
// Player
// ---------------------------------------------------------------------------

export async function getMyBookings(userId: string, tab: PlayerTab): Promise<PlayerBooking[]> {
  const supabase = await createClient();
  const now = new Date().toISOString();
  let query = supabase.from("bookings").select(PLAYER_SELECT).eq("booked_by", userId).limit(100);
  if (tab === "upcoming") query = query.in("status", LIVE_STATUSES).gt("ends_at", now).order("starts_at");
  else if (tab === "past") query = query.in("status", LIVE_STATUSES).lte("ends_at", now).order("starts_at", { ascending: false });
  else query = query.in("status", ENDED_STATUSES).order("starts_at", { ascending: false });
  const { data, error } = await query;
  if (error) throw error;
  return data as PlayerBooking[];
}

export async function getMyBooking(id: string, userId: string): Promise<PlayerBooking | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("bookings")
    .select(PLAYER_SELECT)
    .eq("id", id)
    .eq("booked_by", userId)
    .maybeSingle();
  if (error) throw error;
  return data as PlayerBooking | null;
}

// ---------------------------------------------------------------------------
// Owner
// ---------------------------------------------------------------------------

export async function getOwnerBookings(ownerId: string, tab: OwnerTab): Promise<OwnerBooking[]> {
  const supabase = await createClient();
  const now = new Date().toISOString();
  let query = supabase.from("bookings").select(OWNER_SELECT).eq("court.venue.owner_id", ownerId).limit(200);
  if (tab === "requests") query = query.eq("status", "pending").gt("respond_by", now).order("respond_by");
  else if (tab === "upcoming") query = query.in("status", LIVE_STATUSES).gt("ends_at", now).order("starts_at");
  else if (tab === "past") query = query.in("status", LIVE_STATUSES).lte("ends_at", now).order("starts_at", { ascending: false });
  else query = query.in("status", ENDED_STATUSES).order("starts_at", { ascending: false });
  const { data, error } = await query;
  if (error) throw error;
  return data as OwnerBooking[];
}

export async function getOwnerBooking(id: string, ownerId: string): Promise<OwnerBooking | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("bookings")
    .select(OWNER_SELECT)
    .eq("id", id)
    .eq("court.venue.owner_id", ownerId)
    .maybeSingle();
  if (error) throw error;
  return data as OwnerBooking | null;
}

/** Live bookings per day of the week starting `weekStart`, Monday first, across the owner's courts. */
export async function getOwnerWeekCounts(ownerId: string, weekStart: string): Promise<number[]> {
  const supabase = await createClient();
  return Promise.all(
    weekDates(weekStart).map(async (d) => {
      const { count, error } = await supabase
        .from("bookings")
        .select("id, court:courts!inner(venue:venues!inner(owner_id))", { count: "exact", head: true })
        .eq("court.venue.owner_id", ownerId)
        .in("status", LIVE_STATUSES)
        .gte("starts_at", manilaDateHourToUtc(d, 0).toISOString())
        .lt("starts_at", manilaDateHourToUtc(d, 24).toISOString());
      if (error) throw error;
      return count ?? 0;
    }),
  );
}

/** Live bookings that overlap today (Manila), across all the owner's courts. */
export async function getOwnerToday(ownerId: string): Promise<OwnerBooking[]> {
  const supabase = await createClient();
  const today = manilaDateString(new Date());
  const from = manilaDateHourToUtc(today, 0).toISOString();
  const to = manilaDateHourToUtc(addDaysToDateString(today, 1), 0).toISOString();
  const { data, error } = await supabase
    .from("bookings")
    .select(OWNER_SELECT)
    .eq("court.venue.owner_id", ownerId)
    .in("status", LIVE_STATUSES)
    .lt("starts_at", to)
    .gt("ends_at", from)
    .order("starts_at")
    .limit(100);
  if (error) throw error;
  return data as OwnerBooking[];
}
