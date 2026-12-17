"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { PostgrestError } from "@supabase/supabase-js";
import { getSessionProfile, requireRole } from "@/lib/auth/guards";
import type { FormState } from "@/lib/auth/actions";
import { createClient } from "@/lib/supabase/server";
import { safeNextPath } from "@/lib/validators/auth";

/** Messages raised in SQL are written for people; show those, hide the rest. */
function dbMessage(error: PostgrestError | null, fallback = "Something went wrong. Please try again."): string {
  if (!error) return fallback;
  if (["P0001", "P0002", "22023", "42501"].includes(error.code) && error.message) return error.message;
  return fallback;
}

const createBookingSchema = z.object({
  courtId: z.guid(),
  startsAt: z.iso.datetime({ offset: true }),
  hours: z.number().int().min(1).max(12),
  paymentMethod: z.enum(["gcash_qr", "pay_at_venue"]),
  returnTo: z.string().max(300),
  displayName: z.string().trim().max(40, "Keep the name under 40 characters.").optional(),
});

export type CreateBookingInput = z.input<typeof createBookingSchema>;

/**
 * Book a court. Prices and status are decided by the database
 * (create_booking); the client only says which hours and how to pay.
 * On success, goes to the new booking's page.
 */
export async function createBooking(input: CreateBookingInput): Promise<{ error?: string }> {
  const parsed = createBookingSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues.some((i) => i.path[0] === "displayName") ? "Keep the name under 40 characters." : "Pick your hours and a payment method." };
  }
  const { courtId, startsAt, hours, paymentMethod } = parsed.data;
  const returnTo = safeNextPath(parsed.data.returnTo);

  const session = await getSessionProfile();
  if (!session) redirect(`/login?next=${encodeURIComponent(returnTo)}`);
  if (!session.profile.profile_completed) redirect(`/onboarding?next=${encodeURIComponent(returnTo)}`);

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_booking", {
    p_court_id: courtId,
    p_starts_at: startsAt,
    p_hours: hours,
    p_payment_method: paymentMethod,
    p_display_name: parsed.data.displayName || undefined,
  });
  if (error || !data) return { error: dbMessage(error) };
  redirect(`/bookings/${data}?new=1`);
}

const decisionSchema = z.object({
  id: z.guid(),
  decision: z.enum(["accept", "reject"]),
  reason: z.string().trim().max(500),
});

/** Owner accepts or rejects a pending request (reject needs a reason). */
export async function decideBooking(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireRole("owner", "/owner");
  const values = {
    id: String(fd.get("id") ?? ""),
    decision: String(fd.get("decision") ?? ""),
    reason: String(fd.get("reason") ?? ""),
  };
  const parsed = decisionSchema.safeParse(values);
  if (!parsed.success) return { error: "Something went wrong. Please try again.", values: { reason: values.reason } };
  const { id, decision, reason } = parsed.data;
  if (decision === "reject" && reason.length < 3) {
    return { fieldErrors: { reason: ["Add a short reason for the player."] }, values: { reason } };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("owner_decide_booking", {
    p_booking_id: id,
    p_decision: decision,
    p_reason: decision === "reject" ? reason : undefined,
  });
  if (error) {
    refresh();
    return { error: dbMessage(error), values: { reason } };
  }
  // The request card disappears once decided, so confirm at page level.
  const returnTo = safeNextPath(String(fd.get("return_to") ?? "/owner")).replace(/[?&]decided=[^&]*/, "");
  redirect(`${returnTo}${returnTo.includes("?") ? "&" : "?"}decided=${data}`);
}

const CANCEL_REASONS = ["rain", "maintenance", "private_event", "emergency", "other"] as const;

/** Player cancels their own booking (rules enforced by player_cancel_booking). */
export async function cancelMyBooking(_prev: FormState, fd: FormData): Promise<FormState> {
  const id = z.guid().safeParse(String(fd.get("id") ?? ""));
  if (!id.success) return { error: "Booking not found." };
  const session = await getSessionProfile();
  if (!session) redirect(`/login?next=${encodeURIComponent(`/bookings/${id.data}`)}`);

  const supabase = await createClient();
  const { error } = await supabase.rpc("player_cancel_booking", { p_booking_id: id.data });
  if (error) {
    refresh();
    return { error: dbMessage(error) };
  }
  redirect(`/bookings/${id.data}?cancelled=1`);
}

const ownerCancelSchema = z.object({
  id: z.guid(),
  reason: z.enum(CANCEL_REASONS, { error: "Choose a reason." }),
  note: z.string().trim().max(500, "Keep the note under 500 characters."),
});

/** Owner cancels a confirmed booking with a reason and optional note. */
export async function ownerCancelBooking(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireRole("owner", "/owner");
  const values = { id: String(fd.get("id") ?? ""), reason: String(fd.get("reason") ?? ""), note: String(fd.get("note") ?? "") };
  const parsed = ownerCancelSchema.safeParse(values);
  if (!parsed.success) {
    return { fieldErrors: z.flattenError(parsed.error).fieldErrors as Record<string, string[]>, values };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("owner_cancel_booking", {
    p_booking_id: parsed.data.id,
    p_reason: parsed.data.reason,
    p_note: parsed.data.note || undefined,
  });
  if (error) {
    refresh();
    return { error: dbMessage(error), values };
  }
  redirect(`/owner/bookings/${parsed.data.id}?decided=cancelled`);
}
