"use server";

import { refresh } from "next/cache";
import { redirect, RedirectType } from "next/navigation";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { PostgrestError } from "@supabase/supabase-js";
import { requireRole } from "@/lib/auth/guards";
import type { FormState } from "@/lib/auth/actions";
import { createAdminClient } from "@/lib/supabase/admin";
import { isPlaceholderEmail, placeholderEmail } from "@/lib/claims/placeholder";
import { issueClaim } from "@/lib/claims/server";
import { viewQuery } from "@/lib/reports/inbox";
import { requestOrigin } from "@/lib/request-origin";
import { createClient } from "@/lib/supabase/server";
import { slugify } from "@/lib/slug";
import { BUCKETS } from "@/lib/storage";
import { safeNextPath } from "@/lib/validators/auth";
import { ownerInviteSchema, reviewNoteSchema, venueCreateSchema } from "@/lib/validators/venue";

function str(fd: FormData, key: string): string {
  const v = fd.get(key);
  return typeof v === "string" ? v : "";
}

export async function reviewOwnerApplication(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireRole("admin", "/admin/applications");
  const decision = str(fd, "decision");
  const parsed = reviewNoteSchema.safeParse({ id: str(fd, "id"), note: str(fd, "note") });
  if (!parsed.success || (decision !== "approve" && decision !== "reject")) return { error: "Invalid request." };
  if (decision === "reject" && parsed.data.note.length < 3) {
    return { fieldErrors: { note: ["Add a short reason for the applicant."] }, values: { note: parsed.data.note } };
  }

  const supabase = await createClient();
  const { error } =
    decision === "approve"
      ? await supabase.rpc("approve_owner_application", { p_id: parsed.data.id, p_note: parsed.data.note || undefined })
      : await supabase.rpc("reject_owner_application", { p_id: parsed.data.id, p_note: parsed.data.note });
  if (error) return { error: ["P0001", "P0002", "22023"].includes(error.code) ? error.message : "Could not save the review." };
  // The pending card disappears after review, so confirm at page level.
  redirect(`/admin/applications?reviewed=${decision === "approve" ? "approved" : "rejected"}`);
}

function dbMessage(error: PostgrestError): string {
  if (["P0001", "P0002", "22023", "42501"].includes(error.code) && error.message) return error.message;
  return "Something went wrong. Please try again.";
}

const USER_ROLES = ["player", "owner", "admin"] as const;

/** Suspend or restore a venue, with an optional note that goes to the owner. */
export async function setVenueSuspended(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireRole("admin", "/admin/venues");
  const id = z.guid().safeParse(str(fd, "venue_id"));
  if (!id.success) return { error: "Venue not found." };
  const suspended = str(fd, "suspended") === "true";
  const note = str(fd, "note").trim();
  if (note.length > 500) return { error: "Keep the note under 500 characters.", values: { note } };

  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_set_venue_suspended", {
    p_venue_id: id.data,
    p_suspended: suspended,
    p_note: note || undefined,
  });
  if (error) return { error: dbMessage(error), values: { note } };
  // The row can leave the filtered list, so confirm at page level.
  redirect(withFlag(str(fd, "return_to"), "/admin/venues", "changed", suspended ? "suspended" : "restored"));
}

/** Suspend or restore a user account. */
export async function setUserSuspended(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireRole("admin", "/admin/users");
  const id = z.guid().safeParse(str(fd, "user_id"));
  if (!id.success) return { error: "User not found." };
  const suspended = str(fd, "suspended") === "true";
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_set_suspended", { p_user_id: id.data, p_suspended: suspended });
  if (error) return { error: dbMessage(error) };
  refresh();
  return { message: suspended ? "Account suspended." : "Account restored." };
}

/** Back to the admin list the form was on (filters kept), with a confirmation flag. */
function withFlag(returnTo: string, fallback: string, key: string, value: string): string {
  const back = safeNextPath(returnTo, fallback);
  const url = new URL(back === fallback || back.startsWith(`${fallback}?`) ? back : fallback, "http://local");
  url.searchParams.delete("deleted");
  url.searchParams.delete("moderated");
  url.searchParams.delete("changed");
  url.searchParams.set(key, value);
  return `${url.pathname}${url.search}`;
}

type Supabase = Awaited<ReturnType<typeof createClient>>;

/** Remove every file directly inside "<folder>/" of a bucket. Best effort: a leftover file is only storage. */
async function clearFolder(supabase: Supabase, bucket: string, folder: string): Promise<void> {
  const { data, error } = await supabase.storage.from(bucket).list(folder, { limit: 1000 });
  if (error || !data?.length) return;
  const paths = data.filter((f) => f.id).map((f) => `${folder}/${f.name}`);
  if (paths.length) await supabase.storage.from(bucket).remove(paths);
}

/** A deleted user's problem reports go too, screenshots first. */
async function deleteReportsBy(supabase: Supabase, userId: string): Promise<void> {
  const { data } = await supabase.from("problem_reports").select("screenshot_path").eq("user_id", userId);
  const paths = data?.flatMap((r) => r.screenshot_path ?? []) ?? [];
  if (paths.length) await supabase.storage.from(BUCKETS.problemScreenshots).remove(paths);
  await supabase.from("problem_reports").delete().eq("user_id", userId);
}

/** Mark a problem report resolved, or open it again. */
export async function setReportResolved(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireRole("admin", "/admin/problems");
  const id = z.guid().safeParse(str(fd, "id"));
  if (!id.success) return { error: "Report not found." };
  const resolve = str(fd, "resolved") === "true";
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("problem_reports")
    .update({ resolved_at: resolve ? new Date().toISOString() : null })
    .eq("id", id.data)
    .select("id");
  if (error) return { error: dbMessage(error) };
  if (!data.length) return { error: "That report no longer exists. Refresh to update the list." };
  // Back to the list they were on, with an Undo.
  const query = viewQuery(str(fd, "view"));
  query.set("done", resolve ? "resolved" : "reopened");
  query.set("report", id.data);
  redirect(`/admin/problems?${query}`, RedirectType.replace);
}

/** Delete a problem report and its screenshot for good. */
export async function deleteReport(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireRole("admin", "/admin/problems");
  const id = z.guid().safeParse(str(fd, "id"));
  if (!id.success) return { error: "Report not found." };
  const supabase = await createClient();
  const { data: report, error: readError } = await supabase
    .from("problem_reports")
    .select("screenshot_path")
    .eq("id", id.data)
    .maybeSingle();
  if (readError) return { error: dbMessage(readError) };
  const query = viewQuery(str(fd, "view"));
  // The screenshot goes first: once the row is gone, nothing would find the file.
  if (report?.screenshot_path) {
    const { error } = await supabase.storage.from(BUCKETS.problemScreenshots).remove([report.screenshot_path]);
    if (error) return { error: "Couldn't delete the screenshot, so the report was kept. Please try again." };
  }
  const { data, error } = await supabase.from("problem_reports").delete().eq("id", id.data).select("id");
  if (error) return { error: dbMessage(error) };
  query.set("done", data.length ? "deleted" : "gone");
  redirect(`/admin/problems?${query}`, RedirectType.replace);
}

/**
 * Delete a user. The database anonymizes the account: upcoming bookings are
 * cancelled, the login and personal details are erased, and past bookings and
 * reviews stay under "Deleted user". Then their photo and documents go.
 */
export async function deleteUser(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireRole("admin", "/admin/users");
  const id = z.guid().safeParse(str(fd, "user_id"));
  if (!id.success) return { error: "User not found." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_delete_user", { p_user_id: id.data });
  if (error) return { error: dbMessage(error) };
  await deleteReportsBy(supabase, id.data);
  await Promise.all([clearFolder(supabase, BUCKETS.avatars, id.data), clearFolder(supabase, BUCKETS.ownerDocuments, id.data)]);
  // The user's card disappears, so confirm at page level.
  redirect(withFlag(str(fd, "return_to"), "/admin/users", "deleted", "user"));
}

/**
 * Delete a venue. Never booked: removed outright, photos included. With
 * booking history: archived, upcoming bookings cancelled, past ones kept.
 */
export async function deleteVenue(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireRole("admin", "/admin/venues");
  const id = z.guid().safeParse(str(fd, "venue_id"));
  if (!id.success) return { error: "Venue not found." };
  const note = str(fd, "note").trim();
  if (note.length > 500) return { error: "Keep the note under 500 characters.", values: { note } };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_delete_venue", { p_venue_id: id.data, p_note: note || undefined });
  if (error) return { error: dbMessage(error), values: { note } };
  if (data === "deleted") {
    await Promise.all([clearFolder(supabase, BUCKETS.venuePhotos, id.data), clearFolder(supabase, BUCKETS.paymentQr, id.data)]);
  }
  redirect(withFlag(str(fd, "return_to"), "/admin/venues", "deleted", data === "deleted" ? "venue" : "archived"));
}

/** Delete a review for good. */
export async function deleteReview(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireRole("admin", "/admin/reviews");
  const id = z.guid().safeParse(str(fd, "id"));
  if (!id.success) return { error: "Review not found." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_delete_review", { p_review_id: id.data });
  if (error) return { error: dbMessage(error) };
  redirect(withFlag(str(fd, "return_to"), "/admin/reviews", "moderated", "deleted"));
}

/** Change a user's role. The database refuses to demote an owner who still has venues. */
export async function setUserRole(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireRole("admin", "/admin/users");
  const id = z.guid().safeParse(str(fd, "user_id"));
  const role = z.enum(USER_ROLES).safeParse(str(fd, "role"));
  if (!id.success || !role.success) return { error: "Invalid request." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_set_user_role", { p_user_id: id.data, p_role: role.data });
  if (error) return { error: dbMessage(error) };
  refresh();
  return { message: `Role changed to ${role.data}.` };
}

export type ClaimLinkState = FormState & { claim?: { url: string; userId: string } };

async function claimUrl(token: string): Promise<string> {
  return `${await requestOrigin()}/claim/${token}`;
}

/**
 * Create a court owner's account. With an email, they're sent a link to set
 * their password; without one, the admin gets a claim link to hand them.
 * The admin never sets or sees a password.
 */
export async function inviteCourtOwner(_prev: ClaimLinkState, fd: FormData): Promise<ClaimLinkState> {
  await requireRole("admin", "/admin/owners/new");
  const values = { full_name: str(fd, "full_name"), email: str(fd, "email"), mobile_number: str(fd, "mobile_number") };
  const parsed = ownerInviteSchema.safeParse(values);
  if (!parsed.success) return { fieldErrors: z.flattenError(parsed.error).fieldErrors, values };
  const { full_name, email, mobile_number } = parsed.data;

  const service = createAdminClient();
  if (!service) return { error: "Invites aren't set up: the server is missing SUPABASE_SERVICE_ROLE_KEY.", values };
  // Left unconfirmed without an email, so claiming can send the same invite later.
  const { data, error } = email
    ? await service.auth.admin.inviteUserByEmail(email, { data: { full_name } })
    : await service.auth.admin.createUser({ email: placeholderEmail(randomUUID()), user_metadata: { full_name } });
  if (error) {
    console.error("inviteCourtOwner: auth admin call failed", { code: error.code, status: error.status, message: error.message });
    if (error.code === "email_exists") {
      return { error: "That email already has an account. Find it under Users, open View details and set Role to Owner.", values };
    }
    if (error.code === "over_email_send_rate_limit") {
      return { error: "Too many emails were sent just now. Try again later.", values };
    }
    return { error: email ? "Could not send the invite. Please try again." : "Could not create the account.", values };
  }

  // The role goes through the admin's own session, so the database checks who is asking.
  const supabase = await createClient();
  const results = await Promise.all([
    supabase.rpc("admin_set_user_role", { p_user_id: data.user.id, p_role: "owner" }),
    service.from("profiles").update({ full_name, mobile_number }).eq("id", data.user.id),
  ]);
  if (results.some((r) => r.error)) {
    return { error: "The account was created but isn't fully set up. Check it under Users." };
  }
  if (email) redirect(`/admin/venues/new?owner=${data.user.id}&invited=1`);

  const token = await issueClaim(service, data.user.id);
  if (!token) return { error: "The account was created, but not its link. Make one under Users." };
  return { claim: { url: await claimUrl(token), userId: data.user.id } };
}

/** Replace an unclaimed account's link, for one that was lost, cancelled or expired. */
export async function createClaimLink(_prev: ClaimLinkState, fd: FormData): Promise<ClaimLinkState> {
  await requireRole("admin", "/admin/users");
  const id = z.guid().safeParse(str(fd, "user_id"));
  const service = createAdminClient();
  if (!id.success || !service) return { error: "Could not make a link." };
  const [{ data: claim }, { data: account }] = await Promise.all([
    service.from("owner_claims").select("user_id").eq("user_id", id.data).maybeSingle(),
    service.auth.admin.getUserById(id.data),
  ]);
  // Only accounts still waiting to be claimed: never a way into one in use.
  const user = account.user;
  if (!user || user.last_sign_in_at || !(claim || isPlaceholderEmail(user.email))) {
    return { error: "This account can't be claimed by link." };
  }
  const token = await issueClaim(service, id.data);
  if (!token) return { error: "Could not make a link." };
  refresh();
  return { claim: { url: await claimUrl(token), userId: id.data } };
}

/**
 * Set or correct an account's email. Someone who has never signed in is sent the
 * set-password email there. For an account in use this changes the address they
 * sign in with, so the dialog asks the admin to confirm it.
 */
export async function setOwnerEmail(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireRole("admin", "/admin/users");
  const values = { email: str(fd, "email") };
  const id = z.guid().safeParse(str(fd, "user_id"));
  const parsed = z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address")).safeParse(values.email);
  if (!parsed.success || isPlaceholderEmail(parsed.data)) {
    return { fieldErrors: { email: ["Enter a valid email address"] }, values };
  }
  const service = createAdminClient();
  if (!id.success || !service) return { error: "Could not save the email.", values };

  const { data: account } = await service.auth.admin.getUserById(id.data);
  const user = account.user;
  if (!user) return { error: "Could not find that account.", values };
  // An account that has signed in keeps its password: just change the email. Otherwise send the set-password link.
  const used = Boolean(user.last_sign_in_at);

  const email = parsed.data;
  const { error: updateError } = await service.auth.admin.updateUserById(id.data, used ? { email, email_confirm: true } : { email });
  if (updateError) {
    console.error("setOwnerEmail: update failed", { code: updateError.code, status: updateError.status, message: updateError.message });
    return { fieldErrors: { email: ["Couldn't use that email. It may already have an account: try another."] }, values };
  }
  if (used) {
    refresh();
    return { message: `Saved. The email is now ${email}.` };
  }
  const { error } = await service.auth.admin.inviteUserByEmail(email);
  if (error) {
    console.error("setOwnerEmail: invite failed", { code: error.code, status: error.status, message: error.message });
    if (error.code === "over_email_send_rate_limit") return { error: "Too many emails were sent just now. Try again later.", values };
    return { error: "The email was saved but the invite wasn't sent. Try again.", values };
  }
  refresh();
  return { message: `Saved. We sent a set-password link to ${email}.` };
}

export async function cancelClaimLink(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireRole("admin", "/admin/users");
  const id = z.guid().safeParse(str(fd, "user_id"));
  const service = createAdminClient();
  if (!id.success || !service) return { error: "Could not cancel the link." };
  // Expired rather than deleted, so a new link can still be made.
  const { error } = await service.from("owner_claims").update({ expires_at: new Date().toISOString() }).eq("user_id", id.data);
  if (error) return { error: "Could not cancel the link." };
  refresh();
  return { message: "Link cancelled." };
}

/** Add a venue that belongs to the chosen owner. It stays unpublished until they finish it. */
export async function createVenueForOwner(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireRole("admin", "/admin/venues/new");
  const values = Object.fromEntries(
    ["owner_id", "name", "barangay", "address", "contact_number", "description", "lat", "lng"].map((k) => [k, str(fd, k)]),
  );
  const parsed = venueCreateSchema.safeParse(values);
  const owner = z.guid().safeParse(values.owner_id);
  if (!parsed.success || !owner.success) {
    return {
      fieldErrors: {
        ...(parsed.success ? {} : z.flattenError(parsed.error).fieldErrors),
        ...(owner.success ? {} : { owner_id: ["Pick the court owner."] }),
      },
      values,
    };
  }
  const v = parsed.data;

  const supabase = await createClient();
  const base = slugify(v.name);
  for (let attempt = 0; attempt < 6; attempt++) {
    const slug =
      attempt === 0 ? base : attempt < 5 ? `${base}-${attempt + 1}` : `${base}-${Math.random().toString(36).slice(2, 7)}`;
    const { error } = await supabase.rpc("admin_create_venue", {
      p_owner_id: owner.data,
      p_name: v.name,
      p_slug: slug,
      p_barangay: v.barangay,
      p_address: v.address,
      p_lat: v.lat!,
      p_lng: v.lng!,
      p_contact_number: v.contact_number ?? undefined,
      p_description: v.description ?? undefined,
    });
    if (!error) redirect("/admin/venues?created=1");
    if (error.code !== "23505") return { error: dbMessage(error), values };
  }
  return { error: "Could not create the venue. Please try again.", values };
}
