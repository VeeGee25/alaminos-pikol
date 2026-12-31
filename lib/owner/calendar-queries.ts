import "server-only";

import { createClient } from "@/lib/supabase/server";
import { effectiveStatus, LIVE_STATUSES } from "@/lib/bookings/status";
import { toCells, type WeekCell, type WeekRow } from "@/lib/bookings/week";
import { manilaDateHourToUtc } from "@/lib/time";
import type { CalBooking } from "./calendar";

/** get_court_week for each court, keyed by court id. Owners see their own courts even when unpublished. */
export async function getCourtWeeks(courtIds: string[], weekStart: string): Promise<Map<string, WeekCell[]>> {
  const supabase = await createClient();
  const results = await Promise.all(
    courtIds.map((id) => supabase.rpc("get_court_week", { p_court_id: id, p_week_start: weekStart })),
  );
  const out = new Map<string, WeekCell[]>();
  results.forEach((r, i) => {
    if (r.error) throw r.error;
    out.set(courtIds[i], toCells(r.data as WeekRow[]));
  });
  return out;
}

/**
 * Pending and confirmed bookings, plus reservations taken outside the app, on
 * these courts that overlap the Manila dates [fromDate, toDate), with the
 * name. RLS limits rows to the venue owner's courts.
 */
export async function getCalendarBookings(courtIds: string[], fromDate: string, toDate: string): Promise<CalBooking[]> {
  if (courtIds.length === 0) return [];
  const supabase = await createClient();
  const from = manilaDateHourToUtc(fromDate, 0).toISOString();
  const to = manilaDateHourToUtc(toDate, 0).toISOString();
  const external = supabase
    .from("external_reservations")
    .select("id, court_id, starts_at, ends_at, name, notes, source")
    .in("court_id", courtIds)
    .lt("starts_at", to)
    .gt("ends_at", from)
    .order("starts_at")
    .limit(1000);
  const app = supabase
    .from("bookings")
    .select(
      "id, court_id, starts_at, ends_at, status, respond_by, payment_status, is_open_play, display_name, player:profiles!bookings_booked_by_fkey(full_name)",
    )
    .in("court_id", courtIds)
    .in("status", LIVE_STATUSES)
    .lt("starts_at", to)
    // Includes a booking from the evening before that runs past midnight.
    .gt("ends_at", from)
    .order("starts_at")
    .limit(1000);
  const [{ data, error }, outside] = await Promise.all([app, external]);
  if (error) throw error;
  if (outside.error) throw outside.error;
  const now = new Date();
  const booked: CalBooking[] = data.map((b) => ({
    id: b.id,
    courtId: b.court_id,
    startsAt: new Date(b.starts_at).toISOString(),
    endsAt: new Date(b.ends_at).toISOString(),
    status: effectiveStatus(b.status, b.respond_by, now),
    playerName: b.display_name ?? b.player?.full_name ?? null,
    isOpenPlay: b.is_open_play,
    paymentStatus: b.payment_status,
  }));
  return booked.concat(
    outside.data.map((r) => ({
      id: r.id,
      courtId: r.court_id,
      startsAt: new Date(r.starts_at).toISOString(),
      endsAt: new Date(r.ends_at).toISOString(),
      status: "accepted",
      playerName: r.name,
      isOpenPlay: false,
      paymentStatus: "not_applicable",
      note: r.notes,
      isExternal: true,
      isWalkIn: r.source === "walk_in",
    })),
  );
}
