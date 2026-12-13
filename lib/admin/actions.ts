"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { PostgrestError } from "@supabase/supabase-js";
import { requireRole } from "@/lib/auth/guards";
import type { FormState } from "@/lib/auth/actions";
import { createClient } from "@/lib/supabase/server";
import { BUCKETS } from "@/lib/storage";
import { safeNextPath } from "@/lib/validators/auth";
import { reviewNoteSchema } from "@/lib/validators/venue";

function str(fd: FormData, key: string): string {
  const v = fd.get(key);
  return typeof v === "string" ? v : "";
}

export async function reviewOwnerApplication(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireRole("admin", "/admin/applications");
  const decision = str(fd, "decision");
  const parsed = reviewNoteSchema.safeParse({ id: str(fd, "id"), note: str(fd, "note") });
  if (!parsed.success || (decision !== "approve" && decision !== "reject")) return { error: "Invalid request." };
  if (decision === "reject" && parsed.data.note.length < 3) {
    return { fieldErrors: { note: ["Add a short reason for the applicant."] }, values: { note: parsed.data.note } };
  }

  const supabase = await createClient();
  const { error } =
    decision === "approve"
      ? await supabase.rpc("approve_owner_application", { p_id: parsed.data.id, p_note: parsed.data.note || undefined })
      : await supabase.rpc("reject_owner_application", { p_id: parsed.data.id, p_note: parsed.data.note });
  if (error) return { error: ["P0001", "P0002", "22023"].includes(error.code) ? error.message : "Could not save the review." };
  // The pending card disappears after review, so confirm at page level.
  redirect(`/admin/applications?reviewed=${decision === "approve" ? "approved" : "rejected"}`);
}

function dbMessage(error: PostgrestError): string {
  if (["P0001", "P0002", "22023", "42501"].includes(error.code) && error.message) return error.message;
  return "Something went wrong. Please try again.";
}

const USER_ROLES = ["player", "owner", "admin"] as const;

/** Suspend or restore a venue, with an optional note that goes to the owner. */
export async function setVenueSuspended(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireRole("admin", "/admin/venues");
  const id = z.guid().safeParse(str(fd, "venue_id"));
  if (!id.success) return { error: "Venue not found." };
  const suspended = str(fd, "suspended") === "true";
  const note = str(fd, "note").trim();
  if (note.length > 500) return { error: "Keep the note under 500 characters.", values: { note } };

  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_set_venue_suspended", {
    p_venue_id: id.data,
    p_suspended: suspended,
    p_note: note || undefined,
  });
  if (error) return { error: dbMessage(error), values: { note } };
  refresh();
  return { message: suspended ? "Venue suspended. The owner was notified." : "Venue restored. The owner was notified." };
}

/** Suspend or restore a user account. */
export async function setUserSuspended(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireRole("admin", "/admin/users");
  const id = z.guid().safeParse(str(fd, "user_id"));
  if (!id.success) return { error: "User not found." };
  const suspended = str(fd, "suspended") === "true";
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_set_suspended", { p_user_id: id.data, p_suspended: suspended });
  if (error) return { error: dbMessage(error) };
  refresh();
  return { message: suspended ? "Account suspended." : "Account restored." };
}

/** Back to the admin list the form was on (filters kept), with a confirmation flag. */
function withFlag(returnTo: string, fallback: string, key: string, value: string): string {
  const back = safeNextPath(returnTo, fallback);
  const url = new URL(back === fallback || back.startsWith(`${fallback}?`) ? back : fallback, "http://local");
  url.searchParams.delete("deleted");
  url.searchParams.delete("moderated");
  url.searchParams.set(key, value);
  return `${url.pathname}${url.search}`;
}

type Supabase = Awaited<ReturnType<typeof createClient>>;

/** Remove every file directly inside "<folder>/" of a bucket. Best effort: a leftover file is only storage. */
async function clearFolder(supabase: Supabase, bucket: string, folder: string): Promise<void> {
  const { data, error } = await supabase.storage.from(bucket).list(folder, { limit: 1000 });
  if (error || !data?.length) return;
  const paths = data.filter((f) => f.id).map((f) => `${folder}/${f.name}`);
  if (paths.length) await supabase.storage.from(bucket).remove(paths);
}

/**
 * Delete a user. The database anonymizes the account: upcoming bookings are
 * cancelled, the login and personal details are erased, and past bookings and
 * reviews stay under "Deleted user". Then their photo and documents go.
 */
export async function deleteUser(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireRole("admin", "/admin/users");
  const id = z.guid().safeParse(str(fd, "user_id"));
  if (!id.success) return { error: "User not found." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_delete_user", { p_user_id: id.data });
  if (error) return { error: dbMessage(error) };
  await Promise.all([clearFolder(supabase, BUCKETS.avatars, id.data), clearFolder(supabase, BUCKETS.ownerDocuments, id.data)]);
  // The user's card disappears, so confirm at page level.
  redirect(withFlag(str(fd, "return_to"), "/admin/users", "deleted", "user"));
}

/**
 * Delete a venue. Never booked: removed outright, photos included. With
 * booking history: archived, upcoming bookings cancelled, past ones kept.
 */
export async function deleteVenue(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireRole("admin", "/admin/venues");
  const id = z.guid().safeParse(str(fd, "venue_id"));
  if (!id.success) return { error: "Venue not found." };
  const note = str(fd, "note").trim();
  if (note.length > 500) return { error: "Keep the note under 500 characters.", values: { note } };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_delete_venue", { p_venue_id: id.data, p_note: note || undefined });
  if (error) return { error: dbMessage(error), values: { note } };
  if (data === "deleted") {
    await Promise.all([clearFolder(supabase, BUCKETS.venuePhotos, id.data), clearFolder(supabase, BUCKETS.paymentQr, id.data)]);
  }
  redirect(withFlag(str(fd, "return_to"), "/admin/venues", "deleted", data === "deleted" ? "venue" : "archived"));
}

/** Delete a review for good. */
export async function deleteReview(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireRole("admin", "/admin/reviews");
  const id = z.guid().safeParse(str(fd, "id"));
  if (!id.success) return { error: "Review not found." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_delete_review", { p_review_id: id.data });
  if (error) return { error: dbMessage(error) };
  redirect(withFlag(str(fd, "return_to"), "/admin/reviews", "moderated", "deleted"));
}

/** Change a user's role. The database refuses to demote an owner who still has venues. */
export async function setUserRole(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireRole("admin", "/admin/users");
  const id = z.guid().safeParse(str(fd, "user_id"));
  const role = z.enum(USER_ROLES).safeParse(str(fd, "role"));
  if (!id.success || !role.success) return { error: "Invalid request." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_set_user_role", { p_user_id: id.data, p_role: role.data });
  if (error) return { error: dbMessage(error) };
  refresh();
  return { message: `Role changed to ${role.data}.` };
}
