/** Plain words for what Supabase Auth reports. Never show its own messages. */
export const TOO_MANY = "Too many tries just now. Wait a few minutes, then try again.";

export function isRateLimit(code: string | undefined): boolean {
  return code === "over_request_rate_limit" || code === "over_email_send_rate_limit";
}

export function authErrorMessage(error: { code?: string }, fallback: string): string {
  return isRateLimit(error.code) ? TOO_MANY : fallback;
}

export const WEAK_PASSWORD = "Choose a stronger password with at least 8 characters.";
