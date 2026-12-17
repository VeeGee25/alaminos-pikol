import { z } from "zod";

/**
 * Public env vars. Next.js inlines NEXT_PUBLIC_* at build time only when they
 * are referenced literally, so each one is listed explicitly.
 */
const publicSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1),
  NEXT_PUBLIC_SITE_URL: z.url().optional(),
  /** Web push key; push stays off in the UI until it's set. */
  NEXT_PUBLIC_VAPID_PUBLIC_KEY: z.string().min(1).optional(),
  /** "true" once the notification function can send email (Resend, or Mailpit locally). */
  NEXT_PUBLIC_EMAIL_NOTIFICATIONS: z.string().optional(),
});

export const publicEnv = publicSchema.parse({
  NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL || undefined,
  NEXT_PUBLIC_VAPID_PUBLIC_KEY: process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || undefined,
  NEXT_PUBLIC_EMAIL_NOTIFICATIONS: process.env.NEXT_PUBLIC_EMAIL_NOTIFICATIONS || undefined,
});

/** Whether notification emails are offered in Settings. Off until email is set up. */
export const emailNotificationsEnabled = publicEnv.NEXT_PUBLIC_EMAIL_NOTIFICATIONS === "true";

/** Server-only env vars. Call only from server code. */
export function serverEnv() {
  if (typeof window !== "undefined") {
    throw new Error("serverEnv() must not be called in the browser");
  }
  return z
    .object({
      SUPABASE_SERVICE_ROLE_KEY: z.string().min(1).optional(),
      /** Service account JSON key (or its base64) for Google Sheets; the feature is hidden without it. */
      GOOGLE_SERVICE_ACCOUNT_KEY: z.string().optional(),
      /** Shared secret the database and cron send to /api/sheets/sync. Without it that route refuses everything. */
      /** Claude API key for converting an owner's own sheet layout into the Reservations template. Optional. */
      ANTHROPIC_API_KEY: z.string().optional(),
      /** Model for that conversion. */
      SHEET_AI_MODEL: z.string().optional(),
      SHEET_SYNC_SECRET: z.string().min(16).optional(),
    })
    .parse(process.env);
}
