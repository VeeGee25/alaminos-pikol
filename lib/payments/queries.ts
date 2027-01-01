import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { OwnerBooking } from "@/lib/bookings/queries";
import { bookingName, LIVE_STATUSES } from "@/lib/bookings/status";
import { BUCKETS } from "@/lib/storage";

const OWNER_SELECT =
  "*, court:courts!inner(id, name, venue:venues!inner(id, name, slug, owner_id)), player:profiles!bookings_booked_by_fkey(full_name, mobile_number)" as const;

export type PaymentTab = "review" | "unpaid" | "no_show" | "paid";

/**
 * The owner's bookings by payment state:
 *   review   proof sent, waiting for the owner
 *   unpaid   ended, confirmed, still unpaid (not no-shows)
 *   no_show  marked as no-shows
 *   paid     recently paid
 * Every match is read, so the search and the count cover the whole list.
 */
export async function getOwnerPayments(
  ownerId: string,
  tab: PaymentTab,
  filter: { venueId?: string; q?: string } = {},
): Promise<OwnerBooking[]> {
  const supabase = await createClient();
  const now = new Date().toISOString();
  const rows: OwnerBooking[] = [];
  for (;;) {
    let query = supabase.from("bookings").select(OWNER_SELECT).eq("court.venue.owner_id", ownerId).in("status", LIVE_STATUSES);
    if (filter.venueId) query = query.eq("court.venue.id", filter.venueId);
    if (tab === "review") query = query.eq("payment_status", "proof_submitted").order("payment_submitted_at");
    else if (tab === "unpaid")
      query = query.eq("payment_status", "unpaid").eq("is_no_show", false).lte("ends_at", now).order("starts_at", { ascending: false });
    else if (tab === "no_show") query = query.eq("is_no_show", true).order("starts_at", { ascending: false });
    else query = query.eq("payment_status", "paid").order("paid_confirmed_at", { ascending: false });
    const { data, error } = await query.order("id").range(rows.length, rows.length + 999);
    if (error) throw error;
    if (data.length === 0) break;
    rows.push(...(data as OwnerBooking[]));
  }
  const q = filter.q?.trim().toLowerCase();
  if (!q) return rows;
  return rows.filter((b) => `${bookingName(b)} ${b.player?.full_name ?? ""} ${b.payment_reference ?? ""}`.toLowerCase().includes(q));
}

/** What is still owed across all dates, in total and per player. */
export async function getOwnerUnpaid(ownerId: string) {
  const rows = await getOwnerPayments(ownerId, "unpaid");
  const byPlayer: Record<string, { total: number; count: number }> = {};
  let cents = 0;
  for (const b of rows) {
    const amount = Math.round(Number(b.total_amount) * 100);
    const p = (byPlayer[b.booked_by] ??= { total: 0, count: 0 });
    p.total = (Math.round(p.total * 100) + amount) / 100;
    p.count += 1;
    cents += amount;
  }
  return { total: cents / 100, count: rows.length, byPlayer };
}

/** Counts for the owner dashboard: proofs to review and unpaid past bookings. */
export async function getOwnerPaymentSummary(ownerId: string): Promise<{ review: number; unpaid: number }> {
  const supabase = await createClient();
  const base = () =>
    supabase
      .from("bookings")
      .select("id, court:courts!inner(venue:venues!inner(owner_id))", { count: "exact", head: true })
      .eq("court.venue.owner_id", ownerId)
      .in("status", LIVE_STATUSES);
  const [review, unpaid] = await Promise.all([
    base().eq("payment_status", "proof_submitted"),
    base().eq("payment_status", "unpaid").eq("is_no_show", false).lte("ends_at", new Date().toISOString()),
  ]);
  return { review: review.count ?? 0, unpaid: unpaid.count ?? 0 };
}

/** A player's no-shows and unpaid past bookings across all venues (owner view). */
export async function getPlayerRecord(userId: string): Promise<{ noShows: number; unpaidPast: number } | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("player_payment_record", { p_user_id: userId });
  if (error || !data?.[0]) return null;
  return { noShows: data[0].no_shows, unpaidPast: data[0].unpaid_past };
}

/** The same record for several players at once, keyed by user id. */
export async function getPlayerRecords(userIds: string[]) {
  const ids = [...new Set(userIds)];
  const records = await Promise.all(ids.map(getPlayerRecord));
  return Object.fromEntries(ids.map((id, i) => [id, records[i]]));
}

/** Short-lived signed URLs for payment proof screenshots (storage RLS decides access). */
export async function signProofUrls(paths: string[]): Promise<Record<string, string>> {
  if (paths.length === 0) return {};
  const supabase = await createClient();
  const { data } = await supabase.storage.from(BUCKETS.paymentProofs).createSignedUrls(paths, 3600);
  const out: Record<string, string> = {};
  for (const d of data ?? []) if (d.path && d.signedUrl) out[d.path] = d.signedUrl;
  return out;
}

export async function signVenueQrUrl(path: string | null): Promise<string | null> {
  if (!path) return null;
  const supabase = await createClient();
  const { data } = await supabase.storage.from(BUCKETS.paymentQr).createSignedUrl(path, 3600);
  return data?.signedUrl ?? null;
}
