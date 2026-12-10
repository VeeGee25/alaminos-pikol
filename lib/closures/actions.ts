"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { PostgrestError } from "@supabase/supabase-js";
import { requireRole } from "@/lib/auth/guards";
import type { FormState } from "@/lib/auth/actions";
import { createClient } from "@/lib/supabase/server";
import { manilaDateHourToUtc } from "@/lib/time";

export interface ClosureFormState extends FormState {
  /** Bookings the closure would cancel; the form asks to confirm when > 0. */
  conflicts?: number;
}

function dbMessage(error: PostgrestError | null): string {
  if (error && ["P0001", "P0002", "42501"].includes(error.code) && error.message) return error.message;
  return "Something went wrong. Please try again.";
}

const DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date.");

const closureSchema = z
  .object({
    venue_id: z.guid({ error: "Pick a venue." }),
    court_ids: z.array(z.guid()),
    all_courts: z.boolean(),
    start_date: DATE,
    start_hour: z.coerce.number().int().min(0).max(23),
    end_date: DATE,
    end_hour: z.coerce.number().int().min(1).max(24),
    reason: z.enum(["rain", "maintenance", "private_event", "emergency", "other"], { error: "Choose a reason." }),
    note: z.string().trim().max(500, "Keep the note under 500 characters."),
  })
  .refine((v) => v.all_courts || v.court_ids.length > 0, { path: ["court_ids"], message: "Pick at least one court." });

/**
 * Create a closure. First submit checks how many bookings it would cancel; if
 * any, the form shows the count and resubmits with confirm=1.
 */
export async function createClosure(_prev: ClosureFormState, fd: FormData): Promise<ClosureFormState> {
  await requireRole("owner", "/owner/closures");
  const allDay = fd.get("all_day") === "on";
  const raw = {
    venue_id: String(fd.get("venue_id") ?? ""),
    court_ids: fd.getAll("court_ids").map(String),
    all_courts: fd.get("all_courts") === "on",
    start_date: String(fd.get("start_date") ?? ""),
    start_hour: allDay ? "0" : String(fd.get("start_hour") ?? ""),
    end_date: String(fd.get("end_date") ?? ""),
    end_hour: allDay ? "24" : String(fd.get("end_hour") ?? ""),
    reason: String(fd.get("reason") ?? ""),
    note: String(fd.get("note") ?? ""),
  };
  const parsed = closureSchema.safeParse(raw);
  if (!parsed.success) return { fieldErrors: z.flattenError(parsed.error).fieldErrors as Record<string, string[]> };
  const v = parsed.data;

  const startsAt = manilaDateHourToUtc(v.start_date, v.start_hour);
  const endsAt = manilaDateHourToUtc(v.end_date, v.end_hour);
  if (endsAt <= startsAt) return { fieldErrors: { end_date: ["The closure must end after it starts."] } };

  const args = {
    p_venue_id: v.venue_id,
    p_court_ids: v.all_courts ? [] : v.court_ids,
    p_starts_at: startsAt.toISOString(),
    p_ends_at: endsAt.toISOString(),
  };
  const supabase = await createClient();

  if (fd.get("confirm") !== "1") {
    const { data: conflicts, error } = await supabase.rpc("closure_conflicts", args);
    if (error) return { error: dbMessage(error) };
    if (conflicts > 0) return { conflicts };
  }

  const { data, error } = await supabase.rpc("create_closure", { ...args, p_reason: v.reason, p_note: v.note || undefined });
  if (error || !data) return { error: dbMessage(error) };
  const result = data as { closures: number; cancelled: number };
  redirect(`/owner/closures?created=${result.closures}&cancelled=${result.cancelled}`);
}

/** Remove a closure (all of its court rows). Cancelled bookings stay cancelled. */
export async function deleteClosure(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireRole("owner", "/owner/closures");
  const ids = z.array(z.guid()).min(1).safeParse(fd.getAll("ids").map(String));
  if (!ids.success) return { error: "Closure not found." };

  const supabase = await createClient();
  for (const id of ids.data) {
    const { error } = await supabase.rpc("delete_closure", { p_closure_id: id });
    if (error) {
      refresh();
      return { error: dbMessage(error) };
    }
  }
  // The list item holding this form disappears, so confirm at page level.
  redirect("/owner/closures?removed=1");
}
