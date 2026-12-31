/**
 * Whether this session was opened by an emailed link a short while ago, which is
 * the only time a password may be set without typing the current one. Reads the
 * verified token's `amr` claim, so it can't be faked from the browser.
 */
const WINDOW_SECONDS = 60 * 60;
const EMAIL_LINK_METHODS = ["otp", "recovery", "invite", "magiclink"];

export function cameFromEmailLink(amr: unknown, nowSeconds = Math.floor(Date.now() / 1000)): boolean {
  if (!Array.isArray(amr)) return false;
  return amr.some((entry) => {
    const { method, timestamp } = (entry ?? {}) as { method?: unknown; timestamp?: unknown };
    return (
      typeof method === "string" &&
      EMAIL_LINK_METHODS.includes(method) &&
      typeof timestamp === "number" &&
      nowSeconds - timestamp <= WINDOW_SECONDS
    );
  });
}
