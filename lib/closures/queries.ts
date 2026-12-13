import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { CancelReason } from "@/lib/bookings/status";

export interface OwnerVenueCourts {
  id: string;
  name: string;
  courts: Array<{ id: string; name: string; is_active: boolean }>;
}

/** The owner's venues with their courts, for the closure form. */
export async function getOwnerVenueCourts(ownerId: string): Promise<OwnerVenueCourts[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("venues")
    .select("id, name, courts(id, name, is_active)")
    .eq("owner_id", ownerId)
    .is("deleted_at", null)
    .order("name");
  if (error) throw error;
  return data.map((v) => ({ ...v, courts: [...v.courts].sort((a, b) => a.name.localeCompare(b.name)) }));
}

/**
 * One closure as the owner made it. A venue-wide closure is stored as one row
 * per court; rows made together (same venue, times, reason, note, created_at)
 * are grouped back into one.
 */
export interface ClosureGroup {
  key: string;
  ids: string[];
  venueName: string;
  courtNames: string[];
  allCourts: boolean;
  startsAt: string;
  endsAt: string;
  reason: CancelReason;
  note: string | null;
  cancelledCount: number;
}

export async function getOwnerClosures(ownerId: string): Promise<{ upcoming: ClosureGroup[]; past: ClosureGroup[] }> {
  const supabase = await createClient();
  const since = new Date(Date.now() - 30 * 86_400_000).toISOString();
  const { data, error } = await supabase
    .from("court_closures")
    .select("id, starts_at, ends_at, reason, note, created_at, court:courts!inner(id, name, venue:venues!inner(id, name, owner_id, courts(count))), bookings(count)")
    .eq("court.venue.owner_id", ownerId)
    .gt("ends_at", since)
    .order("starts_at")
    .limit(300);
  if (error) throw error;

  const groups = new Map<string, ClosureGroup & { venueCourtCount: number }>();
  for (const row of data) {
    const venue = row.court.venue;
    const key = [venue.id, row.starts_at, row.ends_at, row.reason, row.note ?? "", row.created_at].join("|");
    const g =
      groups.get(key) ??
      {
        key,
        ids: [],
        venueName: venue.name,
        courtNames: [],
        allCourts: false,
        startsAt: row.starts_at,
        endsAt: row.ends_at,
        reason: row.reason,
        note: row.note,
        cancelledCount: 0,
        venueCourtCount: venue.courts[0]?.count ?? 0,
      };
    g.ids.push(row.id);
    g.courtNames.push(row.court.name);
    g.cancelledCount += row.bookings[0]?.count ?? 0;
    groups.set(key, g);
  }

  const now = Date.now();
  const all = [...groups.values()].map(({ venueCourtCount, ...g }) => ({
    ...g,
    courtNames: g.courtNames.sort((a, b) => a.localeCompare(b)),
    allCourts: venueCourtCount > 1 && g.ids.length === venueCourtCount,
  }));
  return {
    upcoming: all.filter((g) => new Date(g.endsAt).getTime() > now),
    past: all.filter((g) => new Date(g.endsAt).getTime() <= now).reverse().slice(0, 20),
  };
}
