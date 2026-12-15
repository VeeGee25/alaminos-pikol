import "server-only";
import { displayEmail } from "@/lib/claims/placeholder";

import { LIVE_STATUSES, type BookingStatus } from "@/lib/bookings/status";
import { createClient } from "@/lib/supabase/server";
import { addDaysToDateString, manilaDateHourToUtc, manilaDateString, startOfManilaWeek, weekDates } from "@/lib/time";

const HEAD = { count: "exact", head: true } as const;
const BOOKING_SELECT =
  "id, starts_at, ends_at, created_at, status, respond_by, total_amount, court:courts!inner(name, venue:venues!inner(name)), player:profiles!bookings_booked_by_fkey(full_name)";

export interface AdminBooking {
  id: string;
  starts_at: string;
  ends_at: string;
  created_at: string;
  status: BookingStatus;
  respond_by: string | null;
  total_amount: number | null;
  court: { name: string; venue: { name: string } };
  player: { full_name: string | null } | null;
  /** Imported from the venue's Google Sheet rather than booked in the app. */
  fromSheet?: boolean;
}

const SHEET_SELECT = "id, starts_at, ends_at, created_at, name, total_amount, court:courts!inner(name, venue:venues!inner(name))";

export type BookingView = "all" | "today" | "upcoming" | "past";

export async function getAdminCourts(): Promise<Array<{ id: string; label: string }>> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("courts").select("id, name, venue:venues!inner(name)");
  if (error) throw error;
  return (data as unknown as Array<{ id: string; name: string; venue: { name: string } }>)
    .map((c) => ({ id: c.id, label: `${c.venue.name} · ${c.name}` }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

/** The API returns at most this many rows per request. */
const BATCH = 1000;

async function allRows(batch: (from: number, to: number) => PromiseLike<{ data: unknown; error: unknown }>) {
  const rows: unknown[] = [];
  for (let from = 0; ; from += BATCH) {
    const { data, error } = await batch(from, from + BATCH - 1);
    if (error) throw error;
    rows.push(...(data as unknown[]));
    if ((data as unknown[]).length < BATCH) return rows;
  }
}

/**
 * One page of app and sheet bookings. Search and paging happen here because the
 * two tables are merged, and a search spans the name, venue, court and reference.
 */
export async function getAdminBookings({
  view,
  courtId,
  q,
  page,
  pageSize,
}: {
  view: BookingView;
  courtId?: string;
  q: string;
  page: number;
  pageSize: number;
}): Promise<{ rows: AdminBooking[]; total: number; page: number }> {
  const supabase = await createClient();
  const now = new Date();
  const today = manilaDateString(now);
  const build = (table: "bookings" | "external_reservations") => {
    let query = supabase.from(table).select(table === "bookings" ? BOOKING_SELECT : SHEET_SELECT);
    if (courtId) query = query.eq("court_id", courtId);
    if (view === "all") query = query.gt("ends_at", now.toISOString());
    else if (view === "upcoming") query = query.gt("starts_at", now.toISOString());
    else if (view === "past") query = query.lte("ends_at", now.toISOString());
    else {
      query = query
        .gte("starts_at", manilaDateHourToUtc(today, 0).toISOString())
        .lt("starts_at", manilaDateHourToUtc(today, 24).toISOString());
    }
    // A stable order, so batches never repeat or skip rows.
    return query.order("id");
  };
  const [app, outside] = await Promise.all([
    allRows((from, to) => build("bookings").range(from, to)),
    allRows((from, to) => build("external_reservations").range(from, to)),
  ]);

  const needle = q.toLowerCase();
  const matches = [
    ...(app as AdminBooking[]),
    ...(outside as Array<AdminBooking & { name: string }>).map((r) => ({
      ...r,
      status: "accepted" as const,
      respond_by: null,
      player: { full_name: r.name },
      fromSheet: true,
    })),
  ].filter(
    (b) =>
      !needle ||
      [b.player?.full_name, b.court.venue.name, b.court.name, b.id].some((text) => text?.toLowerCase().includes(needle)),
  );

  // "all" lists the latest entries first. A sheet import shares one created_at, so the soonest goes first.
  const key = view === "all" ? "created_at" : "starts_at";
  const direction = view === "all" || view === "past" ? -1 : 1;
  matches.sort(
    (a, b) => direction * (Date.parse(a[key]) - Date.parse(b[key])) || Date.parse(a.starts_at) - Date.parse(b.starts_at),
  );

  const current = Math.min(page, Math.max(1, Math.ceil(matches.length / pageSize)));
  return { rows: matches.slice((current - 1) * pageSize, current * pageSize), total: matches.length, page: current };
}

export interface Activity {
  id: string;
  kind: "booking" | "user" | "review";
  title: string;
  detail: string;
  at: string;
  status?: { status: BookingStatus; respondBy: string | null };
}

export interface AdminDashboard {
  /** Live bookings per day, Monday first. */
  thisWeek: number[];
  lastWeek: number[];
  newUsers: number;
  activeCourts: number;
  today: { total: number; courts: number; upcoming: number; completed: number };
  activity: Activity[];
}

export async function getAdminDashboard(): Promise<AdminDashboard> {
  const supabase = await createClient();
  const now = new Date();
  const today = manilaDateString(now);
  const monday = startOfManilaWeek(now);
  const midnight = (d: string) => manilaDateHourToUtc(d, 0).toISOString();
  const nextMidnight = (d: string) => manilaDateHourToUtc(d, 24).toISOString();

  // One exact count per day, so a busy fortnight can't hit the API's row cap.
  const perDay = (start: string) =>
    Promise.all(
      weekDates(start).map(async (d) => {
        const [app, sheet] = await Promise.all([
          supabase
            .from("bookings")
            .select("id", HEAD)
            .in("status", LIVE_STATUSES)
            .gte("starts_at", midnight(d))
            .lt("starts_at", nextMidnight(d)),
          supabase
            .from("external_reservations")
            .select("id", HEAD)
            .gte("starts_at", midnight(d))
            .lt("starts_at", nextMidnight(d)),
        ]);
        if (app.error) throw app.error;
        if (sheet.error) throw sheet.error;
        return (app.count ?? 0) + (sheet.count ?? 0);
      }),
    );

  const [thisWeek, lastWeek, newUsers, courts, todays, sheetTodays, bookings, users, reviews] = await Promise.all([
    perDay(monday),
    perDay(addDaysToDateString(monday, -7)),
    supabase.from("profiles").select("id", HEAD).is("deleted_at", null).gte("created_at", midnight(monday)),
    supabase
      .from("courts")
      .select("id, venue:venues!inner(id)", HEAD)
      .eq("is_active", true)
      .eq("venue.is_published", true)
      .eq("venue.is_suspended", false),
    supabase
      .from("bookings")
      .select("court_id, starts_at, ends_at")
      .in("status", LIVE_STATUSES)
      .gte("starts_at", midnight(today))
      .lt("starts_at", nextMidnight(today)),
    supabase
      .from("external_reservations")
      .select("court_id, starts_at, ends_at")
      .gte("starts_at", midnight(today))
      .lt("starts_at", nextMidnight(today)),
    supabase.from("bookings").select(BOOKING_SELECT).order("created_at", { ascending: false }).limit(4),
    supabase.rpc("admin_list_users", { p_limit: 4 }),
    supabase
      .from("reviews")
      .select("id, rating, created_at, venue:venues!inner(name)")
      .order("created_at", { ascending: false })
      .limit(4),
  ]);
  for (const r of [newUsers, courts, todays, sheetTodays, bookings, users, reviews]) if (r.error) throw r.error;

  const rows = [...(todays.data ?? []), ...(sheetTodays.data ?? [])];
  const recentReviews = (reviews.data ?? []) as unknown as Array<{
    id: string;
    rating: number;
    created_at: string;
    venue: { name: string };
  }>;
  const activity: Activity[] = [
    ...((bookings.data ?? []) as unknown as AdminBooking[]).map((b) => ({
      id: b.id,
      kind: "booking" as const,
      title: `New booking by ${b.player?.full_name ?? "a player"}`,
      detail: `${b.court.venue.name} · ${b.court.name}`,
      at: b.created_at,
      status: { status: b.status, respondBy: b.respond_by },
    })),
    ...(users.data ?? []).map((u) => ({
      id: u.id,
      kind: "user" as const,
      title: "New user registered",
      detail: displayEmail(u.email),
      at: u.created_at,
    })),
    ...recentReviews.map((r) => ({
      id: r.id,
      kind: "review" as const,
      title: `${r.rating}-star review submitted`,
      detail: r.venue.name,
      at: r.created_at,
    })),
  ]
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
    .slice(0, 4);

  return {
    thisWeek,
    lastWeek,
    newUsers: newUsers.count ?? 0,
    activeCourts: courts.count ?? 0,
    today: {
      total: rows.length,
      courts: new Set(rows.map((r) => r.court_id)).size,
      upcoming: rows.filter((r) => Date.parse(r.starts_at) > now.getTime()).length,
      completed: rows.filter((r) => Date.parse(r.ends_at) <= now.getTime()).length,
    },
    activity,
  };
}
