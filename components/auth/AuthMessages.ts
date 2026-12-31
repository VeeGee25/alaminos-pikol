/** Human messages for ?error= codes set by the auth routes. */
export const AUTH_ERRORS: Record<string, string> = {
  oauth_failed: "Sign-in with that provider didn't work. Please try again or use email.",
  link_expired: "That link has expired or was already used. Request a new one below.",
  confirm_expired:
    "That link has expired or was already used. If you already confirmed your email, just log in. If not, send yourself a new one.",
  invalid_link: "That link isn't valid. Open the newest email we sent you, or use Forgot password.",
  unknown_provider: "That sign-in option isn't available.",
};
