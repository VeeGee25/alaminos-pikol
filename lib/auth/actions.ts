"use server";

import { refresh, revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient as createBareClient } from "@supabase/supabase-js";
import { z } from "zod";
import { publicEnv } from "@/lib/env";
import { OAUTH_PROVIDERS } from "@/lib/config";
import { requestOrigin } from "@/lib/request-origin";
import { createClient } from "@/lib/supabase/server";
import { getSessionProfile, postAuthRedirectPath } from "@/lib/auth/guards";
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

/** Shape returned to useActionState forms. */
export interface FormState {
  error?: string;
  message?: string;
  fieldErrors?: Record<string, string[] | undefined>;
  /** Echo of submitted values so the form can keep them after an error. */
  values?: Record<string, string>;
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
      return { error: "Please confirm your email first. Check your inbox for the link.", values };
    }
    if (error.code === "invalid_credentials") {
      return { error: "Wrong email or password.", values };
    }
    return { error: error.message, values };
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
  if (error) {
    if (error.code === "weak_password") return { fieldErrors: { password: [error.message] }, values };
    return { error: error.message, values };
  }

  // Same message whether or not the email already exists (no account enumeration).
  return {
    message: `We sent a confirmation link to ${parsed.data.email}. Open it to finish creating your account.`,
  };
}

export async function requestPasswordReset(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = { email: str(formData, "email") };
  const parsed = forgotPasswordSchema.safeParse(values);
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error), values };

  const supabase = await createClient();
  const origin = await requestOrigin();
  await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${origin}/update-password`,
  });

  return { message: "If an account exists for that email, we sent a link to reset your password." };
}

export async function updatePassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = updatePasswordSchema.safeParse({
    password: str(formData, "password"),
    confirm_password: str(formData, "confirm_password"),
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    if (error.code === "same_password") {
      return { fieldErrors: { password: ["Choose a password different from your current one."] } };
    }
    return { error: error.message };
  }

  redirect(await postAuthRedirectPath("/"));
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
    if (error.code === "weak_password") return { fieldErrors: { password: [error.message] } };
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
