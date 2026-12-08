import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { safeNextPath } from "@/lib/validators/auth";

/**
 * Resolve a `next` value that may be a same-origin absolute URL (Supabase's
 * {{ .RedirectTo }}) or a relative path. Anything else falls back to "/".
 */
export function resolveNext(next: string | null, origin: string): string {
  if (next && /^https?:\/\//i.test(next)) {
    try {
      const url = new URL(next);
      if (url.origin === origin || isLocalAlias(url.origin, origin)) {
        return safeNextPath(`${url.pathname}${url.search}`);
      }
    } catch {
      /* fall through */
    }
    return "/";
  }
  return safeNextPath(next);
}

/** localhost and 127.0.0.1 on the same port are the same dev server. */
function isLocalAlias(a: string, b: string) {
  const norm = (o: string) => o.replace("://127.0.0.1", "://localhost");
  return norm(a) === norm(b);
}

/** After a session is established in a route handler: onboarding first if needed. */
export async function destinationAfterAuth(
  supabase: SupabaseClient<Database>,
  userId: string,
  next: string,
): Promise<string> {
  const { data } = await supabase
    .from("profiles")
    .select("profile_completed")
    .eq("id", userId)
    .maybeSingle();
  if (data && !data.profile_completed && !next.startsWith("/update-password")) {
    return `/onboarding?next=${encodeURIComponent(next)}`;
  }
  return next;
}
