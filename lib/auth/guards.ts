import "server-only";

import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/database.types";

export type Profile = Database["public"]["Tables"]["profiles"]["Row"];
export type UserRole = Database["public"]["Enums"]["user_role"];

export interface SessionProfile {
  userId: string;
  email: string | null;
  profile: Profile;
}

/**
 * The signed-in user and their profile, or null. Cached per request.
 * Reads cookies, so callers must render inside <Suspense> (cacheComponents).
 */
export const getSessionProfile = cache(async (): Promise<SessionProfile | null> => {
  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const claims = claimsData?.claims;
  if (!claims?.sub) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", claims.sub)
    .maybeSingle();
  if (!profile) return null;

  return {
    userId: claims.sub,
    email: typeof claims.email === "string" ? claims.email : null,
    profile,
  };
});

function loginUrl(next: string) {
  return `/login?next=${encodeURIComponent(next)}`;
}

/** Require a signed-in user; otherwise go to /login?next=… */
export async function requireUser(next = "/"): Promise<SessionProfile> {
  const session = await getSessionProfile();
  if (!session) redirect(loginUrl(next));
  return session;
}

/** Require a completed profile (name + mobile); otherwise go to onboarding. */
export async function requireCompletedProfile(next = "/"): Promise<SessionProfile> {
  const session = await requireUser(next);
  if (!session.profile.profile_completed) {
    redirect(`/onboarding?next=${encodeURIComponent(next)}`);
  }
  return session;
}

/**
 * Require a role. Admins pass every check. Players who hit owner pages are sent
 * to the owner application; anyone else lacking the role goes home.
 */
export async function requireRole(role: Exclude<UserRole, "player">, next = "/"): Promise<SessionProfile> {
  const session = await requireUser(next);
  const current = session.profile.role;
  const allowed = current === "admin" || current === role;
  if (!allowed) {
    redirect(role === "owner" ? "/owner/apply" : "/");
  }
  return session;
}

/** Where to send a user right after they authenticate. */
export async function postAuthRedirectPath(next: string): Promise<string> {
  const session = await getSessionProfile();
  if (session && !session.profile.profile_completed) {
    return `/onboarding?next=${encodeURIComponent(next)}`;
  }
  return next;
}
