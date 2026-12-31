import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/database.types";
import { addDaysToDateString, manilaDateHourToUtc, manilaDateString, weekDates } from "@/lib/time";
import { ENDED_STATUSES, LIVE_STATUSES, paymentOwed } from "./status";

export type BookingRow = Database["public"]["Tables"]["bookings"]["Row"];

const PLAYER_SELECT =
  "*, court:courts!inner(id, name, venue:venues!inner(id, name, slug, is_published, is_suspended, deleted_at, address, barangay, lat, lng, contact_number, cancellation_cutoff_hours, cancellation_policy_note, gcash_name, gcash_number, qr_image_path))" as const;

const OWNER_SELECT =
  "*, court:courts!inner(id, name, venue:venues!inner(id, name, slug, owner_id)), player:profiles!bookings_booked_by_fkey(full_name, mobile_number)" as const;

const SHEET_SELECT = "id, court_id, starts_at, ends_at, name, notes, source, total_amount, court:courts!inner(name, venue:venues!inner(id, name, owner_id))" as const;

export type PlayerBooking = BookingRow & {
  court: {
    id: string;
    name: string;
    venue: {
      id: string;
      name: string;
      slug: string;
      is_published: boolean;
      is_suspended: boolean;
      deleted_at: string | null;
      address: string;
      barangay: string;
      lat: number | null;
      lng: number | null;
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

/** A reservation imported from the venue's Google Sheet: no player account or status. */
export interface OwnerSheetReservation {
  id: string;
  court_id: string;
  starts_at: string;
  ends_at: string;
  name: string;
  notes: string | null;
  source: string;
  /** From the court's rates; null when an hour has none. */
  total_amount: number | null;
  court: { name: string; venue: { id: string; name: string; owner_id: string } };
}

export type OwnerListItem =
  | { source: "app"; id: string; starts_at: string; booking: OwnerBooking }
  | { source: "sheet"; id: string; starts_at: string; reservation: OwnerSheetReservation };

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

/** Players can open a venue's pages only while it is public. */
export function venueIsOpen(venue: PlayerBooking["court"]["venue"]): boolean {
  return venue.is_published && !venue.is_suspended && !venue.deleted_at;
}

/** Finished games still to be paid, oldest first. */
export async function getBookingsToPay(userId: string): Promise<PlayerBooking[]> {
  const supabase = await createClient();
  const now = new Date();
  const { data, error } = await supabase
    .from("bookings")
    .select(PLAYER_SELECT)
    .eq("booked_by", userId)
    .in("status", LIVE_STATUSES)
    .eq("payment_status", "unpaid")
    .lte("ends_at", now.toISOString())
    .order("starts_at", { ascending: false })
    .limit(50);
  if (error) throw error;
  return (data as PlayerBooking[]).filter((b) => paymentOwed(b, now)).reverse();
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

/** Requests accepted by the clock in the last half hour, so one can't vanish without the owner knowing. */
export async function getRecentlyAutoAccepted(ownerId: string): Promise<OwnerBooking[]> {
  const supabase = await createClient();
  const now = new Date();
  const { data, error } = await supabase
    .from("bookings")
    .select(OWNER_SELECT)
    .eq("court.venue.owner_id", ownerId)
    .in("status", ["pending", "auto_accepted"])
    .lte("respond_by", now.toISOString())
    .gte("respond_by", new Date(now.getTime() - 30 * 60_000).toISOString())
    .gt("ends_at", now.toISOString())
    .order("respond_by", { ascending: false })
    .limit(5);
  if (error) throw error;
  return data as OwnerBooking[];
}

/** The most rows Supabase returns in one request; the Bookings page searches and pages within these. */
export const OWNER_LIST_LIMIT = 1000;

export async function getOwnerBookings(ownerId: string, tab: OwnerTab): Promise<OwnerBooking[]> {
  const supabase = await createClient();
  const now = new Date().toISOString();
  let query = supabase.from("bookings").select(OWNER_SELECT).eq("court.venue.owner_id", ownerId).limit(OWNER_LIST_LIMIT);
  if (tab === "requests") query = query.eq("status", "pending").gt("respond_by", now).order("respond_by");
  else if (tab === "upcoming") query = query.in("status", LIVE_STATUSES).gt("ends_at", now).order("starts_at");
  else if (tab === "past") query = query.in("status", LIVE_STATUSES).lte("ends_at", now).order("starts_at", { ascending: false });
  else query = query.in("status", ENDED_STATUSES).order("starts_at", { ascending: false });
  const { data, error } = await query;
  if (error) throw error;
  return data as OwnerBooking[];
}

async function getOwnerSheetReservations(ownerId: string, tab: "upcoming" | "past"): Promise<OwnerSheetReservation[]> {
  const supabase = await createClient();
  const now = new Date().toISOString();
  let query = supabase
    .from("external_reservations")
    .select(SHEET_SELECT)
    .eq("court.venue.owner_id", ownerId)
    .limit(OWNER_LIST_LIMIT);
  if (tab === "upcoming") query = query.gt("ends_at", now).order("starts_at");
  else query = query.lte("ends_at", now).order("starts_at", { ascending: false });
  const { data, error } = await query;
  if (error) throw error;
  return data as OwnerSheetReservation[];
}

function toListItems(bookings: OwnerBooking[], reservations: OwnerSheetReservation[]): OwnerListItem[] {
  return [
    ...bookings.map((b) => ({ source: "app" as const, id: b.id, starts_at: b.starts_at, booking: b })),
    ...reservations.map((r) => ({ source: "sheet" as const, id: r.id, starts_at: r.starts_at, reservation: r })),
  ];
}

/**
 * One owner tab: app bookings, plus sheet reservations under Upcoming and Past
 * (they are never requests and can't be rejected or cancelled).
 */
export async function getOwnerBookingList(ownerId: string, tab: OwnerTab): Promise<OwnerListItem[]> {
  const [bookings, reservations] = await Promise.all([
    getOwnerBookings(ownerId, tab),
    tab === "upcoming" || tab === "past" ? getOwnerSheetReservations(ownerId, tab) : [],
  ]);
  const items = toListItems(bookings, reservations);
  if (tab === "upcoming" || tab === "past") {
    const direction = tab === "upcoming" ? 1 : -1;
    items.sort((a, b) => direction * (Date.parse(a.starts_at) - Date.parse(b.starts_at)));
  }
  // Each source is capped, so anything past the cap could have gaps.
  return items.slice(0, OWNER_LIST_LIMIT);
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

/** Live bookings and sheet reservations per day of the week starting `weekStart`, Monday first, across the owner's courts. */
export async function getOwnerWeekCounts(ownerId: string, weekStart: string): Promise<number[]> {
  const supabase = await createClient();
  return Promise.all(
    weekDates(weekStart).map(async (d) => {
      const from = manilaDateHourToUtc(d, 0).toISOString();
      const to = manilaDateHourToUtc(d, 24).toISOString();
      const [app, sheet] = await Promise.all([
        supabase
          .from("bookings")
          .select("id, court:courts!inner(venue:venues!inner(owner_id))", { count: "exact", head: true })
          .eq("court.venue.owner_id", ownerId)
          .in("status", LIVE_STATUSES)
          .gte("starts_at", from)
          .lt("starts_at", to),
        supabase
          .from("external_reservations")
          .select("id, court:courts!inner(venue:venues!inner(owner_id))", { count: "exact", head: true })
          .eq("court.venue.owner_id", ownerId)
          .gte("starts_at", from)
          .lt("starts_at", to),
      ]);
      if (app.error) throw app.error;
      if (sheet.error) throw sheet.error;
      return (app.count ?? 0) + (sheet.count ?? 0);
    }),
  );
}

/** All-time count of live bookings and sheet reservations across the owner's courts. */
export async function getOwnerTotalBookings(ownerId: string): Promise<number> {
  const supabase = await createClient();
  const [app, sheet] = await Promise.all([
    supabase
      .from("bookings")
      .select("id, court:courts!inner(venue:venues!inner(owner_id))", { count: "exact", head: true })
      .eq("court.venue.owner_id", ownerId)
      .in("status", LIVE_STATUSES),
    supabase
      .from("external_reservations")
      .select("id, court:courts!inner(venue:venues!inner(owner_id))", { count: "exact", head: true })
      .eq("court.venue.owner_id", ownerId),
  ]);
  if (app.error) throw app.error;
  if (sheet.error) throw sheet.error;
  return (app.count ?? 0) + (sheet.count ?? 0);
}

/** Live bookings and sheet reservations that overlap today (Manila), across all the owner's courts, earliest first. */
export async function getOwnerToday(ownerId: string): Promise<OwnerListItem[]> {
  const supabase = await createClient();
  const today = manilaDateString(new Date());
  const from = manilaDateHourToUtc(today, 0).toISOString();
  const to = manilaDateHourToUtc(addDaysToDateString(today, 1), 0).toISOString();
  const [app, sheet] = await Promise.all([
    supabase
      .from("bookings")
      .select(OWNER_SELECT)
      .eq("court.venue.owner_id", ownerId)
      .in("status", LIVE_STATUSES)
      .lt("starts_at", to)
      .gt("ends_at", from)
      .limit(100),
    supabase
      .from("external_reservations")
      .select(SHEET_SELECT)
      .eq("court.venue.owner_id", ownerId)
      .lt("starts_at", to)
      .gt("ends_at", from)
      .limit(100),
  ]);
  if (app.error) throw app.error;
  if (sheet.error) throw sheet.error;
  return toListItems(app.data as OwnerBooking[], sheet.data as OwnerSheetReservation[]).sort(
    (a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at),
  );
}
