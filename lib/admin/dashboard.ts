import "server-only";
import { getAdminActivity, type Activity } from "@/lib/admin/activity";
import { LIVE_STATUSES, type BookingStatus, type PaymentMethod, type PaymentStatus } from "@/lib/bookings/status";
import { createClient } from "@/lib/supabase/server";
import { addDaysToDateString, manilaDateHourToUtc, manilaDateString, startOfManilaWeek, weekDates } from "@/lib/time";

const HEAD = { count: "exact", head: true } as const;
const VENUE =
  "court:courts!inner(name, venue:venues!inner(id, name, owner:profiles!venues_owner_id_fkey(full_name, mobile_number)))";
const BOOKING_SELECT = `id, starts_at, ends_at, created_at, status, respond_by, total_amount, payment_method, payment_status, ${VENUE}, player:profiles!bookings_booked_by_fkey(full_name, mobile_number)`;

export interface AdminBooking {
  id: string;
  starts_at: string;
  ends_at: string;
  created_at: string;
  status: BookingStatus;
  respond_by: string | null;
  total_amount: number | null;
  payment_method?: PaymentMethod;
  payment_status?: PaymentStatus;
  court: {
    name: string;
    venue: { id: string; name: string; owner: { full_name: string | null; mobile_number: string | null } | null };
  };
  player: { full_name: string | null; mobile_number?: string | null } | null;
  /** Imported from the venue's Google Sheet rather than booked in the app. */
  fromSheet?: boolean;
}

const SHEET_SELECT = `id, starts_at, ends_at, created_at, name, total_amount, ${VENUE}`;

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

/**
 * One page of app and sheet bookings. The two tables are merged here: without a
 * search only the rows that could reach this page are read. A search spans the
 * name, venue, court and reference, so it reads every row in the range.
 */
export async function getAdminBookings({
  view,
  date,
  courtId,
  q,
  page,
  pageSize,
}: {
  view: BookingView;
  /** A Manila calendar day; replaces the view's date range. */
  date?: string;
  courtId?: string;
  q: string;
  page: number;
  pageSize: number;
}): Promise<{ rows: AdminBooking[]; total: number; page: number }> {
  const supabase = await createClient();
  const now = new Date();
  const day = date ?? (view === "today" ? manilaDateString(now) : undefined);
  const ascending = Boolean(day) || view === "upcoming";
  type Table = "bookings" | "external_reservations";
  const build = (table: Table, select: string, head = false) => {
    let query = supabase.from(table).select(select, head ? HEAD : undefined);
    if (courtId) query = query.eq("court_id", courtId);
    if (day) {
      query = query
        .gte("starts_at", manilaDateHourToUtc(day, 0).toISOString())
        .lt("starts_at", manilaDateHourToUtc(day, 24).toISOString());
    } else if (view === "upcoming") query = query.gt("starts_at", now.toISOString());
    else if (view === "past") query = query.lte("ends_at", now.toISOString());
    return query;
  };

  let total = 0;
  let need = Infinity;
  let current = page;
  if (!q) {
    const counts = await Promise.all([build("bookings", "id", true), build("external_reservations", "id", true)]);
    for (const c of counts) {
      if (c.error) throw c.error;
      total += c.count ?? 0;
    }
    current = Math.min(page, Math.max(1, Math.ceil(total / pageSize)));
    need = current * pageSize;
  }

  // Ordered the same way as the merge below, so the first `need` rows of each are enough.
  const read = async (table: Table, select: string) => {
    const rows: unknown[] = [];
    while (rows.length < need) {
      const size = Math.min(BATCH, need - rows.length);
      const { data, error } = await build(table, select)
        .order("starts_at", { ascending })
        .order("id")
        .range(rows.length, rows.length + size - 1);
      if (error) throw error;
      rows.push(...(data as unknown[]));
      if ((data as unknown[]).length < size) break;
    }
    return rows;
  };
  const [app, outside] = await Promise.all([read("bookings", BOOKING_SELECT), read("external_reservations", SHEET_SELECT)]);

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
  matches.sort((a, b) => (ascending ? 1 : -1) * (Date.parse(a.starts_at) - Date.parse(b.starts_at)) || a.id.localeCompare(b.id));

  if (q) {
    total = matches.length;
    current = Math.min(page, Math.max(1, Math.ceil(total / pageSize)));
  }
  return { rows: matches.slice((current - 1) * pageSize, current * pageSize), total, page: current };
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

  const [thisWeek, lastWeek, newUsers, courts, todays, sheetTodays, activity] = await Promise.all([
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
    getAdminActivity(1, 4),
  ]);
  for (const r of [newUsers, courts, todays, sheetTodays]) if (r.error) throw r.error;

  const rows = [...(todays.data ?? []), ...(sheetTodays.data ?? [])];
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
    activity: activity.rows,
  };
}
