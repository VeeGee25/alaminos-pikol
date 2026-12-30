"use server";

import { z } from "zod";
import type { FormState } from "@/lib/auth/actions";
import { findClaim } from "@/lib/claims/server";
import { isPlaceholderEmail } from "@/lib/claims/placeholder";
import { createAdminClient } from "@/lib/supabase/admin";

const emailSchema = z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address"));

/**
 * The owner holding a claim link puts their own email on the account and gets
 * the set-password email there. Public on purpose: the token is the permission.
 * The link keeps working until they sign in, so a mistyped address can be fixed.
 */
export async function claimOwnerAccount(_prev: FormState, fd: FormData): Promise<FormState> {
  const raw = fd.get("email");
  const token = fd.get("token");
  const values = { email: typeof raw === "string" ? raw : "" };
  const parsed = emailSchema.safeParse(values.email);
  if (!parsed.success || isPlaceholderEmail(parsed.data)) {
    return { fieldErrors: { email: ["Enter a valid email address"] }, values };
  }
  const email = parsed.data;

  const service = createAdminClient();
  if (!service) return { error: "This isn't available right now. Please tell the admin.", values };
  const claim = typeof token === "string" ? await findClaim(service, token) : null;
  if (!claim) return { error: "This link has expired or was already used. Ask the admin for a new one.", values };

  const { error: updateError } = await service.auth.admin.updateUserById(claim.userId, { email });
  // Auth reports a taken address as a plain server error, so the message covers both.
  if (updateError) {
    console.error("claimOwnerAccount: update failed", { code: updateError.code, status: updateError.status, message: updateError.message });
    return { fieldErrors: { email: ["Couldn't use that email. It may already have an account: try another."] }, values };
  }
  const { error } = await service.auth.admin.inviteUserByEmail(email);
  if (error) {
    console.error("claimOwnerAccount: invite failed", { code: error.code, status: error.status, message: error.message });
    if (error.code === "over_email_send_rate_limit") {
      return { error: "Too many emails were sent just now. Try again later.", values };
    }
    return { error: "Could not send the email. Please try again.", values };
  }
  return {
    message: `We sent a link to ${email}. Open it to set your password. Wrong address? Enter the right one and send again.`,
    values,
  };
}
