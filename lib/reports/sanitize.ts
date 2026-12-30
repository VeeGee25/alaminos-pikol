/** Keeps secrets out of problem reports. Runs in the browser and again on the server. */

const SECRET_PARAMS = /([?&#](?:token|token_hash|code|access_token|refresh_token|key|secret|apikey)=)[^&\s#"')]+/gi;
/** Claim links carry their token in the path. */
const CLAIM_PATH = /\/claim\/[^/?#\s"')]+/g;
const JWT = /eyJ[\w-]+\.[\w-]+\.[\w-]+/g;
const EMAIL = /[\w.+-]+@[\w-]+\.[\w.-]+/g;

/** A page path without its query string, hash or claim token. */
export function cleanPath(value: string): string {
  let path = value;
  try {
    path = new URL(value, "http://local").pathname;
  } catch {
    path = "/";
  }
  return path.replace(CLAIM_PATH, "/claim/[removed]").slice(0, 300) || "/";
}

/** An error message with tokens and email addresses taken out. */
export function cleanText(value: string): string {
  return value
    .replace(CLAIM_PATH, "/claim/[removed]")
    .replace(SECRET_PARAMS, "$1[removed]")
    .replace(JWT, "[removed]")
    .replace(EMAIL, "[email]")
    .slice(0, 500);
}
