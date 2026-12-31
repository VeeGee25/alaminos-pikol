import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { destinationAfterAuth, resolveNext } from "@/lib/auth/redirects";
import { withNotice } from "@/lib/notices";

const OTP_TYPES: EmailOtpType[] = ["email", "signup", "recovery", "email_change", "invite", "magiclink"];

/** Email links (confirm sign-up, password recovery, email change) using the token_hash flow. */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const next = resolveNext(searchParams.get("next"), origin);

  // Email changes end on their own page, which also works signed out.
  const emailChange = (status: "pending" | "done" | "expired") =>
    NextResponse.redirect(new URL(`/email-change?status=${status}`, origin));

  if (!tokenHash || !type || !OTP_TYPES.includes(type)) {
    return NextResponse.redirect(new URL("/login?error=invalid_link", origin));
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
  if (type === "email_change") {
    if (error) return emailChange("expired");
    // The first of the two links is accepted without a session; the address changes on the second.
    return emailChange(data.session ? "done" : "pending");
  }
  if (error || !data.user) {
    // Send each kind of link to the place a new one can be had.
    const passwordLink = type === "recovery" || type === "invite";
    const url = new URL(passwordLink ? "/forgot-password" : "/login", origin);
    url.searchParams.set("error", passwordLink ? "link_expired" : "confirm_expired");
    if (!passwordLink && next !== "/") url.searchParams.set("next", next);
    // A second tap on a link that already worked leaves the person signed in.
    const { data: session } = await supabase.auth.getClaims();
    if (session?.claims) return NextResponse.redirect(new URL("/?notice=link_used", origin));
    return NextResponse.redirect(url);
  }

  const target = type === "recovery" || type === "invite" ? "/update-password" : next;
  let destination = await destinationAfterAuth(supabase, data.user.id, target);
  if (type === "email" || type === "signup") destination = withNotice(destination, "email_confirmed");
  return NextResponse.redirect(new URL(destination, origin));
}
