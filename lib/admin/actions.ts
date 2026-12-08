"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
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

export async function setVenueSuspended(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireRole("admin", "/admin");
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_set_venue_suspended", {
    p_venue_id: str(fd, "venue_id"),
    p_suspended: str(fd, "suspended") === "true",
  });
  if (error) return { error: "Could not update the venue." };
  refresh();
  return { message: "Venue updated." };
}
