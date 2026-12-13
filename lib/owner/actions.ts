"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { PostgrestError } from "@supabase/supabase-js";
import { requireRole } from "@/lib/auth/guards";
import type { FormState } from "@/lib/auth/actions";
import { createClient } from "@/lib/supabase/server";
import { slugify } from "@/lib/slug";
import { BUCKETS } from "@/lib/storage";
import {
  bookableUntilSchema,
  courtSchema,
  scheduleSchema,
  venueCreateSchema,
  venueDetailsSchema,
  venuePaymentSchema,
  venuePolicySchema,
  type ScheduleInput,
} from "@/lib/validators/venue";

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------

/** Messages we raise in SQL are written for owners; show those, hide the rest. */
function dbMessage(error: PostgrestError | null, fallback = "Something went wrong. Please try again."): string {
  if (!error) return fallback;
  if (["23514", "23P01", "P0001", "P0002", "22023"].includes(error.code)) return error.message;
  if (error.code === "42501") return "You don't have permission to do that.";
  if (error.code === "23505") return "That name is already used. Try another.";
  return fallback;
}

function str(fd: FormData, key: string): string {
  const v = fd.get(key);
  return typeof v === "string" ? v : "";
}

function fieldErrors(error: z.ZodError) {
  return z.flattenError(error).fieldErrors as Record<string, string[] | undefined>;
}

const uuid = z.guid();

async function ownerSession() {
  return requireRole("owner", "/owner");
}

// ---------------------------------------------------------------------------
// Venues
// ---------------------------------------------------------------------------

export async function createVenue(_prev: FormState, fd: FormData): Promise<FormState> {
  const { userId } = await ownerSession();
  const values = {
    name: str(fd, "name"),
    barangay: str(fd, "barangay"),
    address: str(fd, "address"),
    contact_number: str(fd, "contact_number"),
    description: str(fd, "description"),
    lat: str(fd, "lat"),
    lng: str(fd, "lng"),
  };
  const parsed = venueCreateSchema.safeParse(values);
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error), values };

  const supabase = await createClient();
  const base = slugify(parsed.data.name);
  let id: string | null = null;
  for (let attempt = 0; attempt < 6 && !id; attempt++) {
    const slug =
      attempt === 0 ? base : attempt < 5 ? `${base}-${attempt + 1}` : `${base}-${Math.random().toString(36).slice(2, 7)}`;
    const { data, error } = await supabase
      .from("venues")
      .insert({ ...parsed.data, owner_id: userId, slug })
      .select("id")
      .single();
    if (data) id = data.id;
    else if (error?.code !== "23505") return { error: dbMessage(error), values };
  }
  if (!id) return { error: "Could not create the venue. Please try again.", values };

  redirect(`/owner/venues/${id}?created=1`);
}

export async function updateVenueDetails(_prev: FormState, fd: FormData): Promise<FormState> {
  await ownerSession();
  const venueId = uuid.safeParse(str(fd, "venue_id"));
  if (!venueId.success) return { error: "Venue not found." };
  const values = {
    name: str(fd, "name"),
    barangay: str(fd, "barangay"),
    address: str(fd, "address"),
    contact_number: str(fd, "contact_number"),
    description: str(fd, "description"),
    lat: str(fd, "lat"),
    lng: str(fd, "lng"),
  };
  const parsed = venueDetailsSchema.safeParse({ ...values, amenities: fd.getAll("amenities").map(String) });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error), values };

  const supabase = await createClient();
  const { data, error } = await supabase.from("venues").update(parsed.data).eq("id", venueId.data).select("id");
  if (error || !data?.length) return { error: dbMessage(error, "Could not save. Please try again."), values };
  refresh();
  return { message: "Venue details saved." };
}

export async function updateVenuePayment(_prev: FormState, fd: FormData): Promise<FormState> {
  await ownerSession();
  const venueId = uuid.safeParse(str(fd, "venue_id"));
  if (!venueId.success) return { error: "Venue not found." };
  const values = {
    gcash_name: str(fd, "gcash_name"),
    gcash_number: str(fd, "gcash_number"),
    qr_image_path: str(fd, "qr_image_path"),
  };
  const parsed = venuePaymentSchema.safeParse(values);
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error), values };
  if (parsed.data.qr_image_path && !parsed.data.qr_image_path.startsWith(`${venueId.data}/`)) {
    return { error: "Upload the QR image again.", values };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.from("venues").update(parsed.data).eq("id", venueId.data).select("id");
  if (error || !data?.length) return { error: dbMessage(error), values };
  refresh();
  return { message: "Payment details saved." };
}

export async function updateVenuePolicy(_prev: FormState, fd: FormData): Promise<FormState> {
  await ownerSession();
  const venueId = uuid.safeParse(str(fd, "venue_id"));
  if (!venueId.success) return { error: "Venue not found." };
  const values = {
    cancellation_cutoff_hours: str(fd, "cancellation_cutoff_hours"),
    cancellation_policy_note: str(fd, "cancellation_policy_note"),
  };
  const parsed = venuePolicySchema.safeParse(values);
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error), values };

  const supabase = await createClient();
  const { data, error } = await supabase.from("venues").update(parsed.data).eq("id", venueId.data).select("id");
  if (error || !data?.length) return { error: dbMessage(error), values };
  refresh();
  return { message: "Cancellation policy saved." };
}

export async function setVenuePublished(_prev: FormState, fd: FormData): Promise<FormState> {
  await ownerSession();
  const venueId = uuid.safeParse(str(fd, "venue_id"));
  if (!venueId.success) return { error: "Venue not found." };
  const publish = str(fd, "publish") === "true";

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("venues")
    .update({ is_published: publish })
    .eq("id", venueId.data)
    .select("id");
  if (error || !data?.length) return { error: dbMessage(error) };
  refresh();
  return { message: publish ? "Your venue is live." : "Your venue is hidden from players." };
}

// ---------------------------------------------------------------------------
// Venue photos (files are uploaded from the browser to "<venue_id>/…")
// ---------------------------------------------------------------------------

export async function addVenuePhoto(venueId: string, path: string): Promise<{ error?: string }> {
  await ownerSession();
  if (!uuid.safeParse(venueId).success || !path.startsWith(`${venueId}/`) || path.length > 500) {
    return { error: "Invalid photo." };
  }
  const supabase = await createClient();
  const { count } = await supabase
    .from("venue_photos")
    .select("id", { count: "exact", head: true })
    .eq("venue_id", venueId);
  if ((count ?? 0) >= 12) return { error: "A venue can have up to 12 photos." };

  const { error } = await supabase.from("venue_photos").insert({ venue_id: venueId, path, sort_order: count ?? 0 });
  if (error) return { error: dbMessage(error) };
  refresh();
  return {};
}

export async function deleteVenuePhoto(photoId: string): Promise<{ error?: string }> {
  await ownerSession();
  if (!uuid.safeParse(photoId).success) return { error: "Photo not found." };
  const supabase = await createClient();
  const { data: photo } = await supabase.from("venue_photos").select("id, path").eq("id", photoId).maybeSingle();
  if (!photo) return { error: "Photo not found." };

  const { error } = await supabase.from("venue_photos").delete().eq("id", photoId);
  if (error) return { error: dbMessage(error) };
  if (!photo.path.startsWith("/")) await supabase.storage.from(BUCKETS.venuePhotos).remove([photo.path]);
  refresh();
  return {};
}

export async function moveVenuePhoto(photoId: string, direction: "up" | "down"): Promise<{ error?: string }> {
  await ownerSession();
  if (!uuid.safeParse(photoId).success) return { error: "Photo not found." };
  const supabase = await createClient();
  const { data: photo } = await supabase.from("venue_photos").select("venue_id").eq("id", photoId).maybeSingle();
  if (!photo) return { error: "Photo not found." };

  const { data: photos } = await supabase
    .from("venue_photos")
    .select("id")
    .eq("venue_id", photo.venue_id)
    .order("sort_order")
    .order("created_at");
  if (!photos) return { error: "Could not reorder photos." };

  const ids = photos.map((p) => p.id);
  const i = ids.indexOf(photoId);
  const j = direction === "up" ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= ids.length) return {};
  [ids[i], ids[j]] = [ids[j], ids[i]];

  for (const [index, id] of ids.entries()) {
    const { error } = await supabase.from("venue_photos").update({ sort_order: index }).eq("id", id);
    if (error) return { error: dbMessage(error) };
  }
  refresh();
  return {};
}

// ---------------------------------------------------------------------------
// Courts
// ---------------------------------------------------------------------------

function courtValues(fd: FormData) {
  return {
    name: str(fd, "name"),
    is_indoor: fd.get("is_indoor") === "on",
    has_lights: fd.get("has_lights") === "on",
    surface: str(fd, "surface"),
  };
}

export async function createCourt(_prev: FormState, fd: FormData): Promise<FormState> {
  await ownerSession();
  const venueId = uuid.safeParse(str(fd, "venue_id"));
  if (!venueId.success) return { error: "Venue not found." };
  const raw = courtValues(fd);
  const parsed = courtSchema.safeParse(raw);
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error), values: { name: raw.name, surface: raw.surface } };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("courts")
    .insert({ ...parsed.data, venue_id: venueId.data })
    .select("id")
    .single();
  if (error || !data) return { error: dbMessage(error), values: { name: raw.name, surface: raw.surface } };
  redirect(`/owner/courts/${data.id}?created=1`);
}

export async function updateCourtDetails(_prev: FormState, fd: FormData): Promise<FormState> {
  await ownerSession();
  const courtId = uuid.safeParse(str(fd, "court_id"));
  if (!courtId.success) return { error: "Court not found." };
  const raw = courtValues(fd);
  const parsed = courtSchema.safeParse(raw);
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };

  const supabase = await createClient();
  const { data, error } = await supabase.from("courts").update(parsed.data).eq("id", courtId.data).select("id");
  if (error || !data?.length) return { error: dbMessage(error) };
  refresh();
  return { message: "Court details saved." };
}

export async function setCourtActive(_prev: FormState, fd: FormData): Promise<FormState> {
  await ownerSession();
  const courtId = uuid.safeParse(str(fd, "court_id"));
  if (!courtId.success) return { error: "Court not found." };
  const active = str(fd, "active") === "true";

  const supabase = await createClient();
  const { data, error } = await supabase.from("courts").update({ is_active: active }).eq("id", courtId.data).select("id");
  if (error || !data?.length) return { error: dbMessage(error) };
  refresh();
  return { message: active ? "Court is active and bookable." : "Court is inactive. Players can't see it." };
}

export async function setBookableUntil(_prev: FormState, fd: FormData): Promise<FormState> {
  await ownerSession();
  const courtId = uuid.safeParse(str(fd, "court_id"));
  if (!courtId.success) return { error: "Court not found." };
  const parsed = bookableUntilSchema.safeParse(str(fd, "bookable_until"));
  if (!parsed.success) return { fieldErrors: { bookable_until: parsed.error.issues.map((i) => i.message) } };

  const allCourts = str(fd, "all_courts") === "1";

  const supabase = await createClient();
  // One statement for every court at the venue, so players get a single notice (RLS limits it to the owner's courts).
  let query = supabase.from("courts").update({ bookable_until: parsed.data });
  if (allCourts) {
    const { data: court } = await supabase.from("courts").select("venue_id").eq("id", courtId.data).maybeSingle();
    if (!court) return { error: "Court not found." };
    query = query.eq("venue_id", court.venue_id);
  } else {
    query = query.eq("id", courtId.data);
  }
  const { data, error } = await query.select("id");
  if (error || !data?.length) return { error: dbMessage(error) };
  refresh();
  const which = allCourts ? `all ${data.length} courts` : "this court";
  return {
    message: parsed.data
      ? `Booking window saved for ${which}. If this opened a new month, players were notified.`
      : `Booking window cleared for ${which}. Players can't book ${allCourts ? "them" : "it"}.`,
  };
}

export async function saveCourtSchedule(courtId: string, input: ScheduleInput): Promise<{ error?: string; message?: string }> {
  await ownerSession();
  if (!uuid.safeParse(courtId).success) return { error: "Court not found." };
  const parsed = scheduleSchema.safeParse(input);
  if (!parsed.success) return { error: "Some hours or rates are invalid. Check the highlighted rows." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("set_court_schedule", {
    p_court_id: courtId,
    p_hours: parsed.data.hours,
    p_rates: parsed.data.rates,
  });
  if (error) return { error: dbMessage(error) };
  refresh();
  return { message: "Hours and rates saved." };
}

export async function copyCourtSchedule(_prev: FormState, fd: FormData): Promise<FormState> {
  await ownerSession();
  const from = uuid.safeParse(str(fd, "from_court_id"));
  const to = uuid.safeParse(str(fd, "court_id"));
  if (!from.success || !to.success) return { error: "Pick a court to copy from." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("copy_court_schedule", { p_from_court_id: from.data, p_to_court_id: to.data });
  if (error) return { error: dbMessage(error) };
  refresh();
  return { message: "Hours and rates copied." };
}

export async function deleteCourt(_prev: FormState, fd: FormData): Promise<FormState> {
  await ownerSession();
  const courtId = uuid.safeParse(str(fd, "court_id"));
  const venueId = uuid.safeParse(str(fd, "venue_id"));
  if (!courtId.success || !venueId.success) return { error: "Court not found." };

  const supabase = await createClient();
  const { data, error } = await supabase.from("courts").delete().eq("id", courtId.data).select("id");
  if (error?.code === "23503") {
    return { error: "This court has bookings, so it can't be deleted. Keep it inactive to hide it from players." };
  }
  if (error) return { error: dbMessage(error) };
  if (!data?.length) return { error: "Make the court inactive before deleting it." };
  redirect(`/owner/venues/${venueId.data}`);
}
