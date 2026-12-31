import "server-only";
import type { AdminBooking } from "@/lib/admin/dashboard";
import type { BookingStatus } from "@/lib/bookings/status";
import { displayEmail, isPlaceholderEmail } from "@/lib/claims/placeholder";
import { createClient } from "@/lib/supabase/server";

export interface Activity {
  id: string;
  kind: "booking" | "user" | "review";
  title: string;
  detail: string;
  at: string;
  status?: { status: BookingStatus; respondBy: string | null };
  href: string;
}

/** The most rows admin_list_users returns per request. */
const USER_BATCH = 200;
/** The API returns at most this many rows per request. */
const BATCH = 1000;

/** The first `count` rows of a sorted list, read in requests of at most `size`. */
async function newest<T>(count: number, size: number, batch: (offset: number, limit: number) => PromiseLike<{ data: T[] | null; error: unknown }>) {
  const rows: T[] = [];
  while (rows.length < count) {
    const limit = Math.min(size, count - rows.length);
    const { data, error } = await batch(rows.length, limit);
    if (error) throw error;
    rows.push(...(data ?? []));
    if ((data?.length ?? 0) < limit) break;
  }
  return rows;
}

/** One page of new bookings, registrations and reviews, merged, newest first. */
export async function getAdminActivity(page: number, pageSize: number): Promise<{ rows: Activity[]; total: number; page: number }> {
  const supabase = await createClient();
  const head = { count: "exact", head: true } as const;
  const counts = await Promise.all([
    supabase.from("bookings").select("id", head),
    supabase.from("profiles").select("id", head).is("deleted_at", null),
    supabase.from("reviews").select("id", head),
  ]);
  let total = 0;
  for (const c of counts) {
    if (c.error) throw c.error;
    total += c.count ?? 0;
  }
  const current = Math.min(page, Math.max(1, Math.ceil(total / pageSize)));
  // Any one of the three could fill every slot up to the end of this page.
  const need = current * pageSize;

  const [bookings, users, reviews] = await Promise.all([
    newest(need, BATCH, (offset, limit) =>
      supabase
        .from("bookings")
        .select(
          "id, created_at, status, respond_by, court:courts!inner(name, venue:venues!inner(name)), player:profiles!bookings_booked_by_fkey(full_name)",
        )
        .order("created_at", { ascending: false })
        .order("id")
        .range(offset, offset + limit - 1),
    ),
    newest(need, USER_BATCH, (offset, limit) => supabase.rpc("admin_list_users", { p_limit: limit, p_offset: offset })),
    newest(need, BATCH, (offset, limit) =>
      supabase
        .from("reviews")
        .select("id, rating, created_at, venue:venues!inner(name)")
        .order("created_at", { ascending: false })
        .order("id")
        .range(offset, offset + limit - 1),
    ),
  ]);

  const rows: Activity[] = [
    ...(bookings as unknown as AdminBooking[]).map((b) => ({
      id: b.id,
      kind: "booking" as const,
      title: `New booking by ${b.player?.full_name ?? "a player"}`,
      detail: `${b.court.venue.name} · ${b.court.name}`,
      at: b.created_at,
      href: `/admin/bookings?q=${b.id.slice(0, 8)}`,
      status: { status: b.status, respondBy: b.respond_by },
    })),
    ...users.map((u) => ({
      id: u.id,
      kind: "user" as const,
      title: `New user: ${u.full_name || "no name yet"}`,
      detail: displayEmail(u.email),
      at: u.created_at,
      href: `/admin/users?q=${encodeURIComponent((isPlaceholderEmail(u.email) ? u.full_name : u.email) ?? "")}`,
    })),
    ...(reviews as unknown as Array<{ id: string; rating: number; created_at: string; venue: { name: string } }>).map((r) => ({
      id: r.id,
      kind: "review" as const,
      title: `${r.rating}-star review submitted`,
      detail: r.venue.name,
      at: r.created_at,
      href: "/admin/reviews",
    })),
  ].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));

  return { rows: rows.slice((current - 1) * pageSize, need), total, page: current };
}
