import "server-only";

import { effectiveStatus, LIVE_STATUSES, PAYMENT_METHOD_LABELS } from "@/lib/bookings/status";
import { createClient } from "@/lib/supabase/server";
import { manilaDateHourToUtc } from "@/lib/time";
import { saleStatus, sheetStatus, type PeriodRange, type SaleLine } from "./sales";

/** The API returns at most this many rows per request. */
const PAGE = 1000;

async function allRows<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const out: T[] = [];
  for (;;) {
    const { data, error } = await page(out.length, out.length + PAGE - 1);
    if (error) throw error;
    if (!data || data.length === 0) return out;
    out.push(...data);
  }
}

/**
 * Confirmed bookings and sheet reservations starting in the period, oldest
 * first. Requests still waiting are not sales yet. A null owner means every
 * venue, which only an admin can read.
 */
export async function getSaleLines(ownerId: string | null, range: PeriodRange, venueId?: string): Promise<SaleLine[]> {
  const supabase = await createClient();
  const from = manilaDateHourToUtc(range.from, 0).toISOString();
  const to = manilaDateHourToUtc(range.to, 0).toISOString();

  const [bookings, reservations] = await Promise.all([
    allRows((a, b) => {
      let q = supabase
        .from("bookings")
        .select(
          "starts_at, ends_at, hours, total_amount, status, respond_by, payment_status, payment_method, payment_reference, payment_submitted_at, is_no_show, player:profiles!bookings_booked_by_fkey(full_name), court:courts!inner(name, venue:venues!inner(id, name, owner_id))",
        )
        .in("status", LIVE_STATUSES)
        .gte("starts_at", from)
        .lt("starts_at", to);
      if (ownerId) q = q.eq("court.venue.owner_id", ownerId);
      if (venueId) q = q.eq("court.venue.id", venueId);
      return q.order("starts_at").order("id").range(a, b);
    }),
    allRows((a, b) => {
      let q = supabase
        .from("external_reservations")
        .select("starts_at, ends_at, name, source, total_amount, court:courts!inner(name, venue:venues!inner(id, name, owner_id))")
        .gte("starts_at", from)
        .lt("starts_at", to);
      if (ownerId) q = q.eq("court.venue.owner_id", ownerId);
      if (venueId) q = q.eq("court.venue.id", venueId);
      return q.order("starts_at").order("id").range(a, b);
    }),
  ]);

  const now = new Date();
  const lines: SaleLine[] = bookings
    .filter((b) => effectiveStatus(b.status, b.respond_by, now) !== "pending")
    .map((b) => {
      const status = saleStatus({ paymentStatus: b.payment_status, isNoShow: b.is_no_show, endsAt: b.ends_at }, now);
      return {
        startsAt: b.starts_at,
        endsAt: b.ends_at,
        venueId: b.court.venue.id,
        venueName: b.court.venue.name,
        courtName: b.court.name,
        customer: b.player?.full_name ?? "Player",
        hours: b.hours,
        amount: status === "open_play" ? null : Number(b.total_amount),
        status,
        paymentMethod: status === "open_play" ? "" : PAYMENT_METHOD_LABELS[b.payment_method],
        awaitingReview: status === "unpaid" && b.payment_status === "proof_submitted",
        // A rejected proof keeps its reference but has no sent date.
        reference: status === "paid" && b.payment_submitted_at ? b.payment_reference : null,
      };
    });
  for (const r of reservations) {
    lines.push({
      startsAt: r.starts_at,
      endsAt: r.ends_at,
      venueId: r.court.venue.id,
      venueName: r.court.venue.name,
      courtName: r.court.name,
      customer: r.name,
      hours: (Date.parse(r.ends_at) - Date.parse(r.starts_at)) / 3_600_000,
      amount: r.total_amount === null ? null : Number(r.total_amount),
      // A walk-in counts like a booking: upcoming until played, then paid.
      status: r.source === "walk_in" && sheetStatus(r.ends_at, now) === "sheet" ? "upcoming" : sheetStatus(r.ends_at, now),
      paymentMethod: "",
      unrecorded: sheetStatus(r.ends_at, now) === "paid",
    });
  }
  return lines.sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
}
