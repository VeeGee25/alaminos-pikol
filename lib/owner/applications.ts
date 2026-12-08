"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth/guards";
import type { FormState } from "@/lib/auth/actions";
import { createClient } from "@/lib/supabase/server";
import { ownerApplicationSchema } from "@/lib/validators/venue";

function str(fd: FormData, key: string): string {
  const v = fd.get(key);
  return typeof v === "string" ? v : "";
}

export async function submitOwnerApplication(_prev: FormState, fd: FormData): Promise<FormState> {
  const { userId } = await requireUser("/owner/apply");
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
  const { error } = await supabase.rpc("submit_owner_application", {
    p_business_name: parsed.data.business_name,
    p_contact_number: parsed.data.contact_number,
    p_venue_address: parsed.data.venue_address,
    p_document_path: parsed.data.document_path ?? undefined,
  });
  if (error) {
    const known = ["P0001", "42501"].includes(error.code);
    return { error: known ? error.message : "Could not submit your application. Please try again.", values };
  }
  refresh();
  return { message: "Application sent. We'll review it soon." };
}
