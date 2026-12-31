import { NextResponse, type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";
import { safeNextPath } from "@/lib/validators/auth";

/**
 * Refreshes the Supabase session on every request and does the optimistic
 * "signed in?" check for private areas. Role checks (owner/admin) happen in the
 * server layouts, which read the role fresh from the database.
 */

/** Paths that need a signed-in user. */
const PROTECTED_PREFIXES = [
  "/owner",
  "/admin",
  "/bookings",
  "/notifications",
  "/settings",
  "/onboarding",
  "/update-password",
];

/** Inside a protected prefix, but readable by visitors. */
const PUBLIC_PATHS = ["/owner/apply"];

/** Auth pages a signed-in user doesn't need. */
const GUEST_ONLY = ["/login", "/signup"];

function matches(pathname: string, prefixes: string[]) {
  return prefixes.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/** Redirect while keeping any refreshed auth cookies from updateSession. */
function redirectWithCookies(url: URL, from: NextResponse) {
  const res = NextResponse.redirect(url);
  from.cookies.getAll().forEach((c) => res.cookies.set(c));
  return res;
}

export async function proxy(request: NextRequest) {
  const { response, userId } = await updateSession(request);
  const { pathname, search } = request.nextUrl;

  if (!userId && matches(pathname, PROTECTED_PREFIXES) && !PUBLIC_PATHS.includes(pathname)) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    url.searchParams.set("next", `${pathname}${search}`);
    return redirectWithCookies(url, response);
  }

  if (userId && matches(pathname, GUEST_ONLY)) {
    const url = request.nextUrl.clone();
    const failedLink = ["link_expired", "confirm_expired"].includes(url.searchParams.get("error") ?? "");
    // Carry on to where they were headed, not just home.
    const next = safeNextPath(url.searchParams.get("next"));
    const target = new URL(GUEST_ONLY.some((path) => next.startsWith(path)) ? "/" : next, request.url);
    if (failedLink) target.searchParams.set("notice", "link_used");
    return redirectWithCookies(target, response);
  }

  return response;
}

export const config = {
  matcher: [
    // Everything except Next internals, static files and PWA assets.
    "/((?!_next/static|_next/image|favicon.ico|manifest.json|manifest.webmanifest|offline.html|sw.js|icons/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|woff2?)$).*)",
  ],
};
