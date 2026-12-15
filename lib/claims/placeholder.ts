/**
 * The stand-in address of an owner account that has no email yet. `.invalid`
 * never resolves. Keep in sync with supabase/functions/dispatch-notification.
 */
const PLACEHOLDER_DOMAIN = "@pending.invalid";

export function placeholderEmail(id: string): string {
  return `owner-${id}${PLACEHOLDER_DOMAIN}`;
}

export function isPlaceholderEmail(email: string | null | undefined): boolean {
  return Boolean(email?.endsWith(PLACEHOLDER_DOMAIN));
}

export function displayEmail(email: string | null | undefined): string {
  return isPlaceholderEmail(email) ? "No email yet" : (email ?? "");
}
