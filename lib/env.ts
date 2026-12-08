import { z } from "zod";

/**
 * Public env vars. Next.js inlines NEXT_PUBLIC_* at build time only when they
 * are referenced literally, so each one is listed explicitly.
 */
const publicSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1),
  NEXT_PUBLIC_SITE_URL: z.url().optional(),
});

export const publicEnv = publicSchema.parse({
  NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL || undefined,
});

/** Server-only env vars. Call only from server code. */
export function serverEnv() {
  if (typeof window !== "undefined") {
    throw new Error("serverEnv() must not be called in the browser");
  }
  return z
    .object({
      SUPABASE_SERVICE_ROLE_KEY: z.string().min(1).optional(),
      RESEND_API_KEY: z.string().optional(),
      VAPID_PRIVATE_KEY: z.string().optional(),
    })
    .parse(process.env);
}
