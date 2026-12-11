"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { PostgrestError } from "@supabase/supabase-js";
import { requireRole } from "@/lib/auth/guards";
import type { FormState } from "@/lib/auth/actions";
import { createClient } from "@/lib/supabase/server";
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
