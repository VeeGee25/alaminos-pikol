"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth/guards";
import type { FormState } from "@/lib/auth/actions";
import { BUCKETS } from "@/lib/storage";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { ownerApplicationSchema } from "@/lib/validators/venue";

function str(fd: FormData, key: string): string {
  const v = fd.get(key);
  return typeof v === "string" ? v : "";
}

/** The database's own refusals are written for people; anything else isn't. */
function failure(error: { code: string; message: string }, fallback: string): string {
  return ["P0001", "42501"].includes(error.code) ? error.message : fallback;
}

/** The file on the applicant's waiting application, if there is one. */
async function pendingDocument(supabase: Awaited<ReturnType<typeof createClient>>, userId: string) {
  const { data } = await supabase
    .from("owner_applications")
    .select("document_path")
    .eq("user_id", userId)
    .eq("status", "pending")
    .maybeSingle();
  return data?.document_path ?? null;
}

/** Applicants can't delete from the bucket themselves, so this does, inside their own folder only. */
async function deleteDocument(userId: string, path: string | null) {
  if (!path?.startsWith(`${userId}/`) || path.includes("..")) return;
  const { error } = (await createAdminClient()?.storage.from(BUCKETS.ownerDocuments).remove([path])) ?? {};
  if (error) console.error("deleteDocument failed", { message: error.message });
}

export async function submitOwnerApplication(_prev: FormState, fd: FormData): Promise<FormState> {
  const { userId } = await requireUser("/owner/apply");
  const editing = str(fd, "editing") === "1";
  const values = {
    business_name: str(fd, "business_name"),
    contact_number: str(fd, "contact_number"),
    venue_address: str(fd, "venue_address"),
    document_path: str(fd, "document_path"),
  };
  const parsed = ownerApplicationSchema.safeParse(values);
  if (!parsed.success) {
    return { fieldErrors: z.flattenError(parsed.error).fieldErrors as FormState["fieldErrors"], values };
  }
  if (parsed.data.document_path && !parsed.data.document_path.startsWith(`${userId}/`)) {
    return { error: "Please upload the document again.", values };
  }

  const supabase = await createClient();
  const replaced = editing ? await pendingDocument(supabase, userId) : null;
  const { error } = await supabase.rpc(editing ? "update_owner_application" : "submit_owner_application", {
    p_business_name: parsed.data.business_name,
    p_contact_number: parsed.data.contact_number,
    p_venue_address: parsed.data.venue_address,
    p_document_path: parsed.data.document_path ?? undefined,
  });
  if (error) {
    return { error: failure(error, "Could not send your application. Please try again."), values };
  }
  if (replaced !== parsed.data.document_path) await deleteDocument(userId, replaced);
  redirect(`/owner/apply?sent=${editing ? "changes" : "new"}`);
}

export async function withdrawOwnerApplication(): Promise<FormState> {
  const { userId } = await requireUser("/owner/apply");
  const supabase = await createClient();
  const document = await pendingDocument(supabase, userId);
  const { error } = await supabase.rpc("withdraw_owner_application");
  if (error) return { error: failure(error, "Could not withdraw your application. Please try again.") };
  await deleteDocument(userId, document);
  redirect("/owner/apply?sent=withdrawn");
}
