/** Human messages for ?error= codes set by the auth routes. */
export const AUTH_ERRORS: Record<string, string> = {
  oauth_failed: "Sign-in with that provider didn't work. Please try again or use email.",
  link_expired: "That link has expired or was already used. Please request a new one.",
  invalid_link: "That link isn't valid. Please request a new one.",
  unknown_provider: "That sign-in option isn't available.",
};
