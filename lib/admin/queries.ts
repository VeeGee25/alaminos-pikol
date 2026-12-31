import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/database.types";
import { manilaDateHourToUtc, startOfManilaWeek } from "@/lib/time";
import { LIVE_STATUSES } from "@/lib/bookings/status";

type Functions = Database["public"]["Functions"];
export type UserRole = Database["public"]["Enums"]["user_role"];
export type AdminUser = Functions["admin_list_users"]["Returns"][number];

export const ADMIN_USERS_PAGE_SIZE = 25;

// ---------------------------------------------------------------------------
// Overview
// ---------------------------------------------------------------------------

export interface AdminOverview {
  pendingApplications: number;
  users: number;
  owners: number;
  suspendedUsers: number;
  liveVenues: number;
  suspendedVenues: number;
  bookingsThisWeek: number;
  hiddenReviews: number;
}

/** Counts for the admin home page. Admins read every row through RLS. */
export async function getAdminOverview(): Promise<AdminOverview> {
  const supabase = await createClient();
  const weekStart = manilaDateHourToUtc(startOfManilaWeek(new Date()), 0).toISOString();
  const head = { count: "exact", head: true } as const;

  const results = await Promise.all([
    supabase.from("owner_applications").select("id", head).eq("status", "pending"),
    supabase.from("profiles").select("id", head).is("deleted_at", null),
    supabase.from("profiles").select("id", head).is("deleted_at", null).eq("role", "owner"),
    supabase.from("profiles").select("id", head).is("deleted_at", null).eq("is_suspended", true),
    supabase.from("venues").select("id", head).eq("is_published", true).eq("is_suspended", false),
    supabase.from("venues").select("id", head).is("deleted_at", null).eq("is_suspended", true),
    supabase.from("bookings").select("id", head).in("status", LIVE_STATUSES).gte("starts_at", weekStart),
    supabase.from("reviews").select("id", head).eq("is_hidden", true),
  ]);
  for (const r of results) if (r.error) throw r.error;
  const [apps, users, owners, suspendedUsers, liveVenues, suspendedVenues, bookings, hidden] = results.map(
    (r) => r.count ?? 0,
  );
  return {
    pendingApplications: apps,
    users,
    owners,
    suspendedUsers,
    liveVenues,
    suspendedVenues,
    bookingsThisWeek: bookings,
    hiddenReviews: hidden,
  };
}

// ---------------------------------------------------------------------------
// Users
// ---------------------------------------------------------------------------

export interface AdminUserFilter {
  search: string;
  role: UserRole | null;
  suspended: boolean | null;
  page: number;
}

/** Court owners for the owner picker, newest first (the database returns at most 200). */
export async function getOwnerChoices(): Promise<AdminUser[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_list_users", { p_role: "owner", p_suspended: false, p_limit: 200 });
  if (error) throw error;
  return data;
}

/** Every court owner, suspended ones included, newest first (the database returns at most 200). */
export async function getAllOwners(): Promise<AdminUser[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_list_users", { p_role: "owner", p_limit: 200 });
  if (error) throw error;
  return data;
}

export async function getAdminUsers(f: AdminUserFilter): Promise<{ users: AdminUser[]; total: number }> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_list_users", {
    p_search: f.search || undefined,
    p_role: f.role ?? undefined,
    p_suspended: f.suspended ?? undefined,
    p_limit: ADMIN_USERS_PAGE_SIZE,
    p_offset: (f.page - 1) * ADMIN_USERS_PAGE_SIZE,
  });
  if (error) throw error;
  return { users: data, total: data.length > 0 ? Number(data[0].total_count) : 0 };
}

/** Profile pictures for these accounts (admins read every profile through RLS). */
export async function getAvatarUrls(userIds: string[]): Promise<Map<string, string>> {
  if (userIds.length === 0) return new Map();
  const supabase = await createClient();
  const { data, error } = await supabase.from("profiles").select("id, avatar_url").in("id", userIds);
  if (error) throw error;
  return new Map(data.flatMap((p) => (p.avatar_url ? [[p.id, p.avatar_url] as [string, string]] : [])));
}

/** Which of these accounts are still waiting to be claimed, and whether their link works. */
export async function getOwnerClaims(userIds: string[]): Promise<Map<string, { active: boolean }>> {
  if (userIds.length === 0) return new Map();
  const supabase = await createClient();
  const { data, error } = await supabase.from("owner_claims").select("user_id, expires_at").in("user_id", userIds);
  if (error) throw error;
  return new Map(data.map((c) => [c.user_id, { active: Date.parse(c.expires_at) > Date.now() }]));
}

// ---------------------------------------------------------------------------
// Venues
// ---------------------------------------------------------------------------

export type AdminVenueFilter = "all" | "live" | "unpublished" | "suspended" | "sheet";

export interface AdminVenue {
  id: string;
  name: string;
  slug: string;
  barangay: string;
  is_published: boolean;
  is_suspended: boolean;
  created_at: string;
  owner: { id: string; full_name: string | null; mobile_number: string | null } | null;
  court_count: number;
  active_court_count: number;
  sheet_error: boolean;
}

export async function getAdminVenues(filter: AdminVenueFilter): Promise<AdminVenue[]> {
  const supabase = await createClient();
  let query = supabase
    .from("venues")
    .select(
      "id, name, slug, barangay, is_published, is_suspended, created_at, owner:profiles!venues_owner_id_fkey(id, full_name, mobile_number), courts(id, is_active), sheet_links(last_error)",
    )
    .is("deleted_at", null)
    .order("name")
    .limit(500);
  if (filter === "live") query = query.eq("is_published", true).eq("is_suspended", false);
  else if (filter === "unpublished") query = query.eq("is_published", false).eq("is_suspended", false);
  else if (filter === "suspended") query = query.eq("is_suspended", true);
  const { data, error } = await query;
  if (error) throw error;
  const rows = data.map(({ courts, sheet_links, ...v }) => ({
    ...v,
    sheet_error: [sheet_links].flat().some((l) => l?.last_error),
    court_count: courts.length,
    active_court_count: courts.filter((c) => c.is_active).length,
  }));
  return filter === "sheet" ? rows.filter((v) => v.sheet_error) : rows;
}

/** How many app bookings deleting each venue would cancel. */
export async function getUpcomingCounts(venueIds: string[]): Promise<Map<string, number>> {
  const counts = new Map<string, number>();
  if (venueIds.length === 0) return counts;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("bookings")
    .select("court:courts!inner(venue_id)")
    .in("court.venue_id", venueIds)
    .in("status", LIVE_STATUSES)
    .gt("starts_at", new Date().toISOString());
  if (error) throw error;
  for (const b of data) counts.set(b.court.venue_id, (counts.get(b.court.venue_id) ?? 0) + 1);
  return counts;
}

// ---------------------------------------------------------------------------
// Reports
// ---------------------------------------------------------------------------

/** Bookings that fell through, or were no-shows, starting in [from, to). Sales lines leave these out. */
export async function getAdminMissed(from: string, to: string) {
  const supabase = await createClient();
  const rows: Array<{ starts_at: string; status: string; is_no_show: boolean; court: { venue: { id: string; name: string } } }> = [];
  for (;;) {
    const { data, error } = await supabase
      .from("bookings")
      .select("starts_at, status, is_no_show, court:courts!inner(venue:venues!inner(id, name))")
      .or("status.in.(rejected,cancelled_by_player,cancelled_by_owner),is_no_show.eq.true")
      .gte("starts_at", from)
      .lt("starts_at", to)
      .order("id")
      .range(rows.length, rows.length + 999);
    if (error) throw error;
    if (data.length === 0) return rows;
    rows.push(...data);
  }
}
