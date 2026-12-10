"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { PostgrestError } from "@supabase/supabase-js";
import type { FormState } from "@/lib/auth/actions";
import { getSessionProfile, requireRole } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";
import { safeNextPath } from "@/lib/validators/auth";

function dbMessage(error: PostgrestError | null): string {
  if (error && ["P0001", "P0002", "42501"].includes(error.code) && error.message) return error.message;
  return "Something went wrong. Please try again.";
}

/** Back to where the owner acted, with a ?payment=… banner. */
function ownerReturn(fd: FormData, id: string, result: string): never {
  const base = safeNextPath(String(fd.get("return_to") ?? `/owner/bookings/${id}`)).replace(/[?&]payment=[^&]*/, "");
  redirect(`${base}${base.includes("?") ? "&" : "?"}payment=${result}`);
}

const proofSchema = z.object({
  id: z.guid(),
  reference: z
    .string()
    .trim()
    .min(4, "Enter the reference number from your GCash receipt.")
    .max(100, "That reference number is too long.")
    .regex(/^[A-Za-z0-9][A-Za-z0-9 -]*$/, "Use only the letters and numbers of the reference."),
  proof_path: z.string().min(1, "Upload a screenshot of your payment.").max(300),
});

/** Player sends GCash proof (screenshot already uploaded to payment-proofs/<id>/). */
export async function submitPaymentProof(_prev: FormState, fd: FormData): Promise<FormState> {
  const values = {
    id: String(fd.get("id") ?? ""),
    reference: String(fd.get("reference") ?? ""),
    proof_path: String(fd.get("proof_path") ?? ""),
  };
  const session = await getSessionProfile();
  if (!session) redirect(`/login?next=${encodeURIComponent(`/bookings/${values.id}`)}`);

  const parsed = proofSchema.safeParse(values);
  if (!parsed.success) {
    return { fieldErrors: z.flattenError(parsed.error).fieldErrors as Record<string, string[]>, values };
  }
  if (!parsed.data.proof_path.startsWith(`${parsed.data.id}/`)) {
    return { fieldErrors: { proof_path: ["Upload a screenshot of your payment."] }, values };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_payment_proof", {
    p_booking_id: parsed.data.id,
    p_reference: parsed.data.reference,
    p_proof_path: parsed.data.proof_path,
  });
  if (error) {
    refresh();
    return { error: dbMessage(error), values };
  }
  redirect(`/bookings/${parsed.data.id}?payment=sent`);
}

const idSchema = z.guid();

/** Owner confirms proof, or marks an unpaid booking paid (cash). */
export async function confirmPayment(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireRole("owner", "/owner/payments");
  const id = idSchema.safeParse(String(fd.get("id") ?? ""));
  if (!id.success) return { error: "Booking not found." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("owner_confirm_payment", { p_booking_id: id.data });
  if (error) {
    refresh();
    return { error: dbMessage(error) };
  }
  ownerReturn(fd, id.data, "confirmed");
}

const rejectSchema = z.object({
  id: z.guid(),
  note: z.string().trim().min(3, "Tell the player what's wrong with the payment.").max(500, "Keep the note under 500 characters."),
});

/** Owner rejects proof with a note; the booking goes back to unpaid. */
export async function rejectPayment(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireRole("owner", "/owner/payments");
  const values = { id: String(fd.get("id") ?? ""), note: String(fd.get("note") ?? "") };
  const parsed = rejectSchema.safeParse(values);
  if (!parsed.success) {
    return { fieldErrors: z.flattenError(parsed.error).fieldErrors as Record<string, string[]>, values };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("owner_reject_payment", { p_booking_id: parsed.data.id, p_note: parsed.data.note });
  if (error) {
    refresh();
    return { error: dbMessage(error), values };
  }
  ownerReturn(fd, parsed.data.id, "rejected");
}

/** Owner marks a booking as a no-show, or undoes it. */
export async function setNoShow(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireRole("owner", "/owner/payments");
  const id = idSchema.safeParse(String(fd.get("id") ?? ""));
  if (!id.success) return { error: "Booking not found." };
  const noShow = fd.get("no_show") !== "false";
  const supabase = await createClient();
  const { error } = await supabase.rpc("owner_mark_no_show", { p_booking_id: id.data, p_no_show: noShow });
  if (error) {
    refresh();
    return { error: dbMessage(error) };
  }
  ownerReturn(fd, id.data, noShow ? "no_show" : "no_show_undone");
}
