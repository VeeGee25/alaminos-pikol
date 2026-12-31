/** One-time messages shown after a redirect, chosen by `?notice=<code>`. */
export const NOTICES = {
  email_confirmed: "Email confirmed.",
  password_saved: "Password saved.",
  owner_welcome: "Password saved. Add your venue to start taking bookings.",
  link_used: "That link has expired or was already used. You're already logged in.",
} as const;

export type NoticeCode = keyof typeof NOTICES;

export function withNotice(path: string, code: NoticeCode): string {
  return `${path}${path.includes("?") ? "&" : "?"}notice=${code}`;
}
