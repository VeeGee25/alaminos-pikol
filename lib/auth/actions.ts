"use server";

import { refresh, revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient as createBareClient } from "@supabase/supabase-js";
import { z } from "zod";
import { publicEnv } from "@/lib/env";
import { OAUTH_PROVIDERS } from "@/lib/config";
import { requestOrigin } from "@/lib/request-origin";
import { createClient } from "@/lib/supabase/server";
import { getSessionProfile, postAuthRedirectPath } from "@/lib/auth/guards";
import { authErrorMessage, isRateLimit, TOO_MANY, WEAK_PASSWORD } from "@/lib/auth/errors";
import { cameFromEmailLink } from "@/lib/auth/recovery";
import { withNotice } from "@/lib/notices";
import {
  changeEmailSchema,
  changePasswordSchema,
  forgotPasswordSchema,
  safeNextPath,
  signInSchema,
  signUpSchema,
  updatePasswordSchema,
} from "@/lib/validators/auth";
import { profileSchema } from "@/lib/validators/profile";

const AFTER_PASSWORD = "after_password";

/** Shape returned to useActionState forms. */
export interface FormState {
  error?: string;
  message?: string;
  fieldErrors?: Record<string, string[] | undefined>;
  /** Echo of submitted values so the form can keep them after an error. */
  values?: Record<string, string>;
  /** The address that still has to be confirmed, so the form can offer a new link. */
  unconfirmed?: string;
}

function fieldErrors(error: z.ZodError) {
  return z.flattenError(error).fieldErrors as Record<string, string[] | undefined>;
}

function str(formData: FormData, key: string): string {
  const v = formData.get(key);
  return typeof v === "string" ? v : "";
}

// ---------------------------------------------------------------------------
// Email + password
// ---------------------------------------------------------------------------

export async function signInWithPassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = { email: str(formData, "email") };
  const next = safeNextPath(str(formData, "next"));
  const parsed = signInSchema.safeParse({ email: values.email, password: str(formData, "password") });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error), values };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    if (error.code === "email_not_confirmed") {
      return { error: "Confirm your email first. Open the link we sent you.", unconfirmed: parsed.data.email, values };
    }
    if (error.code === "invalid_credentials") {
      return { error: "Wrong email or password.", values };
    }
    return { error: authErrorMessage(error, "Could not log you in. Please try again."), values };
  }

  redirect(await postAuthRedirectPath(next));
}

export async function signUp(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = { email: str(formData, "email") };
  const next = safeNextPath(str(formData, "next"));
  const parsed = signUpSchema.safeParse({
    email: values.email,
    password: str(formData, "password"),
    confirm_password: str(formData, "confirm_password"),
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error), values };

  const supabase = await createClient();
  const origin = await requestOrigin();
  const { error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    // The confirmation email links to /auth/confirm?…&next=<this URL>; see supabase/templates.
    options: { emailRedirectTo: `${origin}${next}` },
  });
  // An address that already has an account gets the same answer as a new one.
  if (error && error.code !== "user_already_exists" && error.code !== "email_exists") {
    if (error.code === "weak_password") return { fieldErrors: { password: [WEAK_PASSWORD] }, values };
    return { error: authErrorMessage(error, "Could not create your account. Please try again."), values };
  }

  // Same message whether or not the email already exists (no account enumeration),
  // worded so it is true either way: an existing account gets no new link.
  return {
    message: `If ${parsed.data.email} is new here, we sent it a confirmation link. Open it to finish creating your account.`,
  };
}

/** A fresh confirmation link for an account that never opened the first one. */
export async function resendConfirmation(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = forgotPasswordSchema.safeParse({ email: str(formData, "email") });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error), values: { email: str(formData, "email") } };
  const next = safeNextPath(str(formData, "next"));

  const supabase = await createClient();
  const origin = await requestOrigin();
  const { error } = await supabase.auth.resend({
    type: "signup",
    email: parsed.data.email,
    options: { emailRedirectTo: `${origin}${next}` },
  });
  if (error && isRateLimit(error.code)) return { error: TOO_MANY };
  if (error && (error.status ?? 0) >= 500) return { error: "Could not send the email. Please try again." };

  return { message: "If that address still needs confirming, we sent a new link. Check spam too." };
}

export async function requestPasswordReset(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = { email: str(formData, "email") };
  const parsed = forgotPasswordSchema.safeParse(values);
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error), values };

  const supabase = await createClient();
  const origin = await requestOrigin();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${origin}/update-password`,
  });
  // Only failures that don't depend on whether the account exists are shown:
  // the per-address email limit would give that away.
  if (error?.code === "over_request_rate_limit") return { error: TOO_MANY, values };
  if ((error?.status ?? 0) >= 500) return { error: "Could not send the email. Please try again.", values };

  // Where to go once the new password is saved. The reset email can't carry it.
  const next = safeNextPath(str(formData, "next"));
  const jar = await cookies();
  if (next === "/") jar.delete(AFTER_PASSWORD);
  else jar.set(AFTER_PASSWORD, next, { httpOnly: true, sameSite: "lax", maxAge: 60 * 60, path: "/" });

  return { message: "If an account exists for that email, we sent a link to reset your password.", values };
}

export async function updatePassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = updatePasswordSchema.safeParse({
    password: str(formData, "password"),
    confirm_password: str(formData, "confirm_password"),
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };

  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  // Any other session changes its password in Settings, where the current one is checked.
  if (!cameFromEmailLink(claimsData?.claims.amr)) redirect("/settings");

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    if (error.code === "same_password") {
      return { fieldErrors: { password: ["Choose a password different from your current one."] } };
    }
    if (error.code === "weak_password") return { fieldErrors: { password: [WEAK_PASSWORD] } };
    return { error: authErrorMessage(error, "Could not save your password. Please try again.") };
  }

  redirect(await postAuthRedirectPath(await afterPasswordPath()));
}

/** Owners land on their dashboard; a new one is told to add a venue. */
async function afterPasswordPath(): Promise<string> {
  const jar = await cookies();
  const next = safeNextPath(jar.get(AFTER_PASSWORD)?.value);
  jar.delete(AFTER_PASSWORD);
  if (next !== "/") return withNotice(next, "password_saved");

  const session = await getSessionProfile();
  if (session?.profile.role !== "owner") return withNotice("/", "password_saved");

  const supabase = await createClient();
  const { count } = await supabase
    .from("venues")
    .select("id", { count: "exact", head: true })
    .eq("owner_id", session.userId);
  return withNotice("/owner", count === 0 ? "owner_welcome" : "password_saved");
}

/** Change password from Settings. The current one is checked first. */
export async function changePassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = changePasswordSchema.safeParse({
    current_password: str(formData, "current_password"),
    password: str(formData, "password"),
    confirm_password: str(formData, "confirm_password"),
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const { current_password, password } = parsed.data;

  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user?.email) redirect("/login?next=/settings");

  // A throwaway client, so checking the password doesn't touch this session's cookies.
  const check = createBareClient(publicEnv.NEXT_PUBLIC_SUPABASE_URL, publicEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error: wrong } = await check.auth.signInWithPassword({ email: data.user.email, password: current_password });
  if (wrong) {
    if (wrong.code === "invalid_credentials") {
      return { fieldErrors: { current_password: ["That isn't your current password."] } };
    }
    return { error: "Could not check your current password. Please wait a while and try again." };
  }

  const { error } = await supabase.auth.updateUser({ password, current_password });
  if (error) {
    if (error.code === "same_password") {
      return { fieldErrors: { password: ["Choose a password different from your current one."] } };
    }
    if (error.code === "weak_password") return { fieldErrors: { password: [WEAK_PASSWORD] } };
    return { error: "Could not change your password. Please try again." };
  }

  // Sign out other devices (and the session the check above just made).
  await supabase.auth.signOut({ scope: "others" });
  return { message: "Password changed. Your other devices have been signed out." };
}

// ---------------------------------------------------------------------------
// Change email
// ---------------------------------------------------------------------------

/**
 * The address only changes after the emailed link is opened, at both the old and
 * the new address (`double_confirm_changes` in supabase/config.jsonc).
 */
export async function changeEmail(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = { email: str(formData, "email") };
  const parsed = changeEmailSchema.safeParse(values);
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error), values };
  const { email } = parsed.data;

  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/login?next=/settings");
  const current = data.user.email;
  if (email === current?.toLowerCase()) {
    return { fieldErrors: { email: ["That's already your email."] }, values };
  }

  const { error } = await supabase.auth.updateUser({ email });
  if (error) {
    if (error.code === "email_exists") {
      return { fieldErrors: { email: ["Another account already uses that email."] }, values };
    }
    if (error.code === "over_email_send_rate_limit") {
      return { error: "Too many emails sent. Please wait a while and try again.", values };
    }
    return { error: "Could not change your email. Please try again.", values };
  }

  // Re-render the page so it shows the pending address.
  refresh();
  return {
    message: current
      ? `Check both inboxes: open the link we sent to ${current} and the one we sent to ${email}.`
      : `Open the link we sent to ${email} to finish.`,
  };
}

// ---------------------------------------------------------------------------
// OAuth (Google, Facebook)
// ---------------------------------------------------------------------------

const providerSchema = z.enum(OAUTH_PROVIDERS);

export async function signInWithOAuth(formData: FormData): Promise<void> {
  const provider = providerSchema.safeParse(str(formData, "provider"));
  const next = safeNextPath(str(formData, "next"));
  if (!provider.success) redirect("/login?error=unknown_provider");

  const supabase = await createClient();
  const origin = await requestOrigin();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: provider.data,
    options: {
      redirectTo: `${origin}/auth/callback?next=${encodeURIComponent(next)}`,
      scopes: provider.data === "facebook" ? "email public_profile" : undefined,
    },
  });
  if (error || !data.url) {
    redirect(`/login?error=oauth_failed&next=${encodeURIComponent(next)}`);
  }
  redirect(data.url);
}

// ---------------------------------------------------------------------------
// Sign out
// ---------------------------------------------------------------------------

export async function signOut(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}

// ---------------------------------------------------------------------------
// Profile
// ---------------------------------------------------------------------------

export async function updateProfile(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = {
    full_name: str(formData, "full_name"),
    mobile_number: str(formData, "mobile_number"),
    avatar_url: str(formData, "avatar_url"),
  };
  const mode = str(formData, "mode") === "onboarding" ? "onboarding" : "settings";
  const next = safeNextPath(str(formData, "next"));

  const session = await getSessionProfile();
  if (!session) redirect(`/login?next=${encodeURIComponent(mode === "onboarding" ? "/onboarding" : "/settings")}`);

  const parsed = profileSchema.safeParse(values);
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error), values };

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update(parsed.data)
    .eq("id", session.userId);
  if (error) return { error: "Could not save your profile. Please try again.", values };

  // The "Complete your profile" banner lives in the root layout; drop cached
  // layouts so it disappears on every page, not just after a hard reload.
  revalidatePath("/", "layout");

  if (mode === "onboarding") redirect(next);
  refresh();
  return { message: "Profile saved.", values: { ...values, mobile_number: parsed.data.mobile_number } };
}
