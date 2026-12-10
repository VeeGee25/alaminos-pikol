"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { PostgrestError } from "@supabase/supabase-js";
import type { FormState } from "@/lib/auth/actions";
import { getSessionProfile, requireRole } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";
import { manilaDateHourToUtc } from "@/lib/time";
import { MAX_PLAYERS_LIMIT, MAX_PRICE_PER_PERSON, SKILL_LEVELS } from "./display";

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

const detailsShape = {
  title: z.string().trim().min(3, "Give the session a title (at least 3 characters).").max(80, "Keep the title under 80 characters."),
  max_players: z.coerce
    .number({ error: "Enter a number." })
    .int("Enter a whole number.")
    .min(2, "At least 2 players, including you.")
    .max(MAX_PLAYERS_LIMIT, `At most ${MAX_PLAYERS_LIMIT} players.`),
  price_per_person: z.coerce
    .number({ error: "Enter an amount (0 for free)." })
    .min(0, "The price can't be negative.")
    .max(MAX_PRICE_PER_PERSON, "That price is too high.")
    .refine((n) => Math.round(n * 100) === n * 100, "Use at most 2 decimals."),
  skill_level: z.enum(SKILL_LEVELS, { error: "Choose a skill level." }),
  description: z.string().trim().max(1000, "Keep the description under 1,000 characters."),
};

const DETAIL_KEYS = ["title", "max_players", "price_per_person", "skill_level", "description"] as const;

function detailValues(fd: FormData): Record<string, string> {
  return Object.fromEntries(DETAIL_KEYS.map((k) => [k, str(fd, k)]));
}

// ---------------------------------------------------------------------------
// Hosting
// ---------------------------------------------------------------------------

const playerHostSchema = z.object({ booking_id: z.guid(), ...detailsShape });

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

const ownerHostSchema = z.object({
  court_id: z.guid({ error: "Choose a court." }),
  date: z.iso.date({ error: "Choose a date." }),
  start_hour: z.coerce.number().int().min(0, "Choose a start time.").max(23, "Choose a start time."),
  hours: z.coerce.number().int().min(1, "Choose how long.").max(12, "At most 12 hours."),
  ...detailsShape,
});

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
