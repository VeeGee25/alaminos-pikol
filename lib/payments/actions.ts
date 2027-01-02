"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { PostgrestError } from "@supabase/supabase-js";
import type { FormState } from "@/lib/auth/actions";
import { getSessionProfile, requireRole } from "@/lib/auth/guards";
import { effectiveStatus } from "@/lib/bookings/status";
import { createClient } from "@/lib/supabase/server";
import { safeNextPath } from "@/lib/validators/auth";
import { withParams } from "@/lib/url";
import { proofSchema, rejectSchema } from "@/lib/validators/forms";

function dbMessage(error: PostgrestError | null): string {
  if (error && ["P0001", "P0002", "42501"].includes(error.code) && error.message) return error.message;
  return "Something went wrong. Please try again.";
}

/** Back to where the owner acted, with a ?payment=… banner. */
function ownerReturn(fd: FormData, id: string, result: string): never {
  const base = safeNextPath(String(fd.get("return_to") ?? `/owner/bookings/${id}`));
  redirect(withParams(base, { payment: result, b: id }));
}

/**
 * After a failed action: if the booking moved on, the form that would show the
 * error is gone, so report it on the page instead.
 */
async function leftBehind(
  supabase: Awaited<ReturnType<typeof createClient>>,
  fd: FormData,
  id: string,
  stillOffered: (b: { payment_status: string; is_no_show: boolean }) => boolean,
) {
  const { data } = await supabase
    .from("bookings")
    .select("status, respond_by, payment_status, is_no_show")
    .eq("id", id)
    .maybeSingle();
  if (!data) return;
  const status = effectiveStatus(data.status, data.respond_by);
  if ((status !== "accepted" && status !== "auto_accepted") || !stillOffered(data)) ownerReturn(fd, id, "changed");
}

/** Player sends GCash proof (screenshot already uploaded to payment-proofs/<id>/). */
export async function submitPaymentProof(_prev: FormState, fd: FormData): Promise<FormState> {
  const values = {
    id: String(fd.get("id") ?? ""),
    proof_path: String(fd.get("proof_path") ?? ""),
    note: String(fd.get("note") ?? ""),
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
    // No longer collected. The database function keeps the argument and ignores it.
    p_reference: "",
    p_proof_path: parsed.data.proof_path,
    p_note: parsed.data.note,
  });
  if (error) {
    // The upload form goes away once the booking stops awaiting proof, so report that on the page.
    const { data: after } = await supabase
      .from("bookings")
      .select("status, respond_by, payment_status")
      .eq("id", parsed.data.id)
      .maybeSingle();
    const status = after && effectiveStatus(after.status, after.respond_by);
    if (after && ((after.payment_status !== "unpaid" && after.payment_status !== "proof_submitted") || (status !== "accepted" && status !== "auto_accepted"))) {
      redirect(`/bookings/${parsed.data.id}?payment=not_sent`);
    }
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
    await leftBehind(supabase, fd, id.data, (b) => b.payment_status === "unpaid" || b.payment_status === "proof_submitted");
    refresh();
    return { error: dbMessage(error) };
  }
  ownerReturn(fd, id.data, "confirmed");
}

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
    await leftBehind(supabase, fd, parsed.data.id, (b) => b.payment_status === "proof_submitted");
    refresh();
    return { error: dbMessage(error), values };
  }
  ownerReturn(fd, parsed.data.id, "rejected");
}

/** Owner takes back a "paid" recorded by mistake. */
export async function unmarkPayment(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireRole("owner", "/owner/payments");
  const id = idSchema.safeParse(String(fd.get("id") ?? ""));
  if (!id.success) return { error: "Booking not found." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("owner_unmark_payment", { p_booking_id: id.data });
  if (error) {
    await leftBehind(supabase, fd, id.data, (b) => b.payment_status === "paid");
    refresh();
    return { error: dbMessage(error) };
  }
  const { data } = await supabase.from("bookings").select("payment_status").eq("id", id.data).maybeSingle();
  ownerReturn(fd, id.data, data?.payment_status === "proof_submitted" ? "unmarked_review" : "unmarked");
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
    await leftBehind(supabase, fd, id.data, (b) => b.is_no_show !== noShow && b.payment_status !== "paid");
    refresh();
    return { error: dbMessage(error) };
  }
  ownerReturn(fd, id.data, noShow ? "no_show" : "no_show_undone");
}
