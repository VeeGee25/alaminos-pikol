"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import type { PostgrestError } from "@supabase/supabase-js";
import { requireRole } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";

const addSchema = z.object({
  courtId: z.guid(),
  startsAt: z.iso.datetime({ offset: true }),
  hours: z.number().int().min(1).max(12),
  name: z.string().trim().max(40, "Keep the name under 40 characters."),
});

/** Messages raised in SQL are written for people; show those, hide the rest. */
function message(error: PostgrestError): string {
  return ["P0001", "P0002", "42501"].includes(error.code) && error.message ? error.message : "Something went wrong. Please try again.";
}

export async function addWalkIn(input: z.input<typeof addSchema>): Promise<{ error?: string }> {
  await requireRole("owner", "/owner/calendar");
  const parsed = addSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the details and try again." };
  const { courtId, startsAt, hours, name } = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("owner_add_walk_in", {
    p_court_id: courtId,
    p_starts_at: startsAt,
    p_hours: hours,
    p_name: name || undefined,
  });
  refresh();
  return error ? { error: message(error) } : {};
}

export async function removeWalkIn(id: string): Promise<{ error?: string }> {
  await requireRole("owner", "/owner/calendar");
  if (!z.guid().safeParse(id).success) return { error: "Walk-in not found." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("owner_remove_walk_in", { p_id: id });
  refresh();
  return error ? { error: message(error) } : {};
}
