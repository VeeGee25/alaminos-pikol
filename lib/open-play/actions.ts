"use server";

import { refresh } from "next/cache";
import { redirect, RedirectType } from "next/navigation";
import { z } from "zod";
import type { PostgrestError } from "@supabase/supabase-js";
import type { FormState } from "@/lib/auth/actions";
import { getSessionProfile, requireRole } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";
import { manilaDateHourToUtc } from "@/lib/time";
import { ownerHostSchema, playerHostSchema, sessionEditSchema } from "@/lib/validators/forms";

function dbMessage(error: PostgrestError | null): string {
  if (error && ["P0001", "P0002", "42501"].includes(error.code) && error.message) return error.message;
  return "Something went wrong. Please try again.";
}

function str(fd: FormData, key: string): string {
  return String(fd.get(key) ?? "");
}

function fieldErrors(error: z.ZodError) {
  return z.flattenError(error).fieldErrors as Record<string, string[]>;
}

const DETAIL_KEYS = ["title", "max_players", "price_per_person", "skill_level", "description"] as const;

function detailValues(fd: FormData): Record<string, string> {
  return Object.fromEntries(DETAIL_KEYS.map((k) => [k, str(fd, k)]));
}

// ---------------------------------------------------------------------------
// Hosting
// ---------------------------------------------------------------------------

/** Player opens their confirmed booking as Open Play. */
export async function hostOpenPlay(_prev: FormState, fd: FormData): Promise<FormState> {
  const values = { booking_id: str(fd, "booking_id"), ...detailValues(fd) };
  const session = await getSessionProfile();
  if (!session) redirect(`/login?next=${encodeURIComponent(`/bookings/${values.booking_id}`)}`);

  const parsed = playerHostSchema.safeParse(values);
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error), values };
  const d = parsed.data;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_open_play", {
    p_booking_id: d.booking_id,
    p_title: d.title,
    p_max_players: d.max_players,
    p_price_per_person: d.price_per_person,
    p_skill_level: d.skill_level,
    p_description: d.description || undefined,
  });
  if (error || !data) {
    refresh();
    return { error: dbMessage(error), values };
  }
  redirect(`/open-play/${data}?hosted=1`);
}

/** Owner books their own court and opens it as Open Play in one step. */
export async function ownerHostOpenPlay(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireRole("owner", "/owner/open-play");
  const values = {
    court_id: str(fd, "court_id"),
    date: str(fd, "date"),
    start_hour: str(fd, "start_hour"),
    hours: str(fd, "hours"),
    ...detailValues(fd),
  };
  const parsed = ownerHostSchema.safeParse(values);
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error), values };
  const d = parsed.data;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("owner_create_open_play", {
    p_court_id: d.court_id,
    p_starts_at: manilaDateHourToUtc(d.date, d.start_hour).toISOString(),
    p_hours: d.hours,
    p_title: d.title,
    p_max_players: d.max_players,
    p_price_per_person: d.price_per_person,
    p_skill_level: d.skill_level,
    p_description: d.description || undefined,
  });
  if (error || !data) return { error: dbMessage(error), values };
  redirect(`/open-play/${data}?hosted=1`);
}

// ---------------------------------------------------------------------------
// Joining and leaving
// ---------------------------------------------------------------------------

/** Join a session; the database locks the session so it never overfills. */
export async function joinOpenPlay(_prev: FormState, fd: FormData): Promise<FormState> {
  const id = z.guid().safeParse(str(fd, "id"));
  if (!id.success) return { error: "Session not found." };
  const back = `/open-play/${id.data}`;
  const session = await getSessionProfile();
  if (!session) redirect(`/login?next=${encodeURIComponent(back)}`);
  if (!session.profile.profile_completed) redirect(`/onboarding?next=${encodeURIComponent(back)}`);

  const supabase = await createClient();
  const { error } = await supabase.rpc("join_open_play", { p_session_id: id.data });
  if (error) {
    refresh();
    return { error: dbMessage(error) };
  }
  redirect(`${back}?joined=1`);
}

export async function leaveOpenPlay(_prev: FormState, fd: FormData): Promise<FormState> {
  const id = z.guid().safeParse(str(fd, "id"));
  if (!id.success) return { error: "Session not found." };
  const back = `/open-play/${id.data}`;
  const session = await getSessionProfile();
  if (!session) redirect(`/login?next=${encodeURIComponent(back)}`);

  const supabase = await createClient();
  const { error } = await supabase.rpc("leave_open_play", { p_session_id: id.data });
  if (error) {
    refresh();
    return { error: dbMessage(error) };
  }
  redirect(`${back}?left=1`);
}

// ---------------------------------------------------------------------------
// Managing (the database checks that the caller is the host)
// ---------------------------------------------------------------------------

export async function updateOpenPlay(_prev: FormState, fd: FormData): Promise<FormState> {
  const values = { id: str(fd, "id"), ...detailValues(fd) };
  const session = await getSessionProfile();
  if (!session) redirect(`/login?next=${encodeURIComponent(`/open-play/${values.id}`)}`);
  const parsed = sessionEditSchema.safeParse(values);
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error), values };
  const d = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase.rpc("update_open_play", {
    p_session_id: d.id,
    p_title: d.title,
    p_max_players: d.max_players,
    p_price_per_person: d.price_per_person,
    p_skill_level: d.skill_level,
    p_description: d.description || undefined,
  });
  if (error) return { error: dbMessage(error), values };
  refresh();
  return { message: "Changes saved." };
}

export async function setOpenPlayClosed(_prev: FormState, fd: FormData): Promise<FormState> {
  const id = z.guid().safeParse(str(fd, "id"));
  if (!id.success) return { error: "Session not found." };
  const supabase = await createClient();
  const closed = str(fd, "closed") === "1";
  const { error } = await supabase.rpc("set_open_play_closed", { p_session_id: id.data, p_closed: closed });
  refresh();
  if (error) return { error: dbMessage(error) };
  return { message: closed ? "Closed to new players." : "Open to new players again." };
}

export async function removeOpenPlayPlayer(_prev: FormState, fd: FormData): Promise<FormState> {
  const ids = z.object({ id: z.guid(), user_id: z.guid() }).safeParse({ id: str(fd, "id"), user_id: str(fd, "user_id") });
  if (!ids.success) return { error: "Player not found." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("remove_open_play_player", { p_session_id: ids.data.id, p_user_id: ids.data.user_id });
  if (error) {
    refresh();
    return { error: dbMessage(error) };
  }
  // The row is gone after this, so the page itself says what happened.
  redirect(`/open-play/${ids.data.id}?removed=1`, RedirectType.replace);
}
