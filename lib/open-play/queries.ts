import "server-only";

import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { createPublicClient } from "@/lib/supabase/public";
import type { Database } from "@/lib/supabase/database.types";
import type { SkillLevel } from "./display";

type Functions = Database["public"]["Functions"];
export type OpenPlayDetail = Functions["get_open_play"]["Returns"][number];
export type RosterEntry = Functions["open_play_roster"]["Returns"][number];

export interface OpenPlayFilters {
  date?: string | null;
  venueId?: string | null;
  skill?: SkillLevel | null;
}

/**
 * Upcoming sessions with spots left (plus the viewer's own when signed in).
 * `anonymous` uses the cookie-less client, for pages that don't depend on
 * who is looking (the home page).
 */
export async function listOpenPlay(filters: OpenPlayFilters = {}, opts: { anonymous?: boolean; limit?: number } = {}) {
  const supabase = opts.anonymous ? createPublicClient() : await createClient();
  const { data, error } = await supabase.rpc("list_open_play", {
    p_date: filters.date ?? undefined,
    p_venue_id: filters.venueId ?? undefined,
    p_skill_level: filters.skill ?? undefined,
    p_limit: opts.limit ?? 50,
  });
  if (error) throw error;
  return data ?? [];
}

export const getOpenPlay = cache(async (id: string): Promise<OpenPlayDetail | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_open_play", { p_session_id: id });
  if (error) throw error;
  return data?.[0] ?? null;
});

/** Whether the host took this player out (players can read their own rows). */
export async function wasRemoved(sessionId: string, userId: string): Promise<boolean> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("open_play_participants")
    .select("id")
    .eq("session_id", sessionId)
    .eq("user_id", userId)
    .not("removed_at", "is", null)
    .limit(1);
  return !!data?.length;
}

/** The venue's own GCash number, for sessions the venue hosts. */
export async function getVenueGcash(venueId: string): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("venues").select("gcash_number").eq("id", venueId).maybeSingle();
  return data?.gcash_number ?? null;
}

/** Everyone in the session, for the host or venue owner (null if it could not be loaded). */
export async function getRoster(id: string): Promise<RosterEntry[] | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("open_play_roster", { p_session_id: id });
  if (error) return null;
  return data ?? [];
}

/** The Open Play session on a booking, if any (host, participants and venue owner can read it). */
export async function getSessionForBooking(bookingId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("open_play_sessions")
    .select("id, title, status, max_players, price_per_person, skill_level")
    .eq("booking_id", bookingId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

const OWNER_SESSION_SELECT =
  "id, title, status, closed_at, max_players, price_per_person, skill_level, host_id, booking:bookings!inner(id, starts_at, ends_at, status, court:courts!inner(id, name, venue:venues!inner(id, name, owner_id)))" as const;

export interface OwnerSession {
  id: string;
  title: string;
  status: Database["public"]["Enums"]["open_play_status"];
  closed_at: string | null;
  max_players: number;
  price_per_person: number;
  skill_level: SkillLevel;
  host_id: string;
  booking: {
    id: string;
    starts_at: string;
    ends_at: string;
    status: Database["public"]["Enums"]["booking_status"];
    court: { id: string; name: string; venue: { id: string; name: string; owner_id: string } };
  };
}

/** Sessions on the owner's courts, upcoming (or past) by start time. */
export async function getOwnerSessions(ownerId: string, when: "upcoming" | "past"): Promise<OwnerSession[]> {
  const supabase = await createClient();
  const now = new Date().toISOString();
  let query = supabase
    .from("open_play_sessions")
    .select(OWNER_SESSION_SELECT)
    .eq("booking.court.venue.owner_id", ownerId)
    .limit(100);
  query = when === "upcoming" ? query.gt("booking.ends_at", now) : query.lte("booking.ends_at", now);
  const { data, error } = await query;
  if (error) throw error;
  const sessions = data as unknown as OwnerSession[];
  const dir = when === "upcoming" ? 1 : -1;
  return sessions.sort((a, b) => dir * a.booking.starts_at.localeCompare(b.booking.starts_at));
}

/** Count of people in each session (RLS lets the host and venue owner read them). */
export async function getTakenCounts(sessionIds: string[]): Promise<Record<string, number>> {
  if (sessionIds.length === 0) return {};
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("open_play_participants")
    .select("session_id")
    .in("session_id", sessionIds)
    .is("left_at", null);
  if (error) throw error;
  const counts: Record<string, number> = {};
  for (const row of data ?? []) counts[row.session_id] = (counts[row.session_id] ?? 0) + 1;
  return counts;
}

/** Other hosts' sessions the player has joined: they belong in "My bookings" too. */
export async function getJoinedSessions(userId: string): Promise<OpenPlayDetail[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("open_play_participants")
    .select("session_id")
    .eq("user_id", userId)
    .is("left_at", null)
    .order("created_at", { ascending: false })
    .limit(30);
  if (error) throw error;
  const sessions = await Promise.all((data ?? []).map((row) => getOpenPlay(row.session_id)));
  return sessions.filter((s): s is OpenPlayDetail => !!s && !s.is_host);
}
