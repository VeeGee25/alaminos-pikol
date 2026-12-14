"use server";

import { refresh, revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { PostgrestError } from "@supabase/supabase-js";
import type { FormState } from "@/lib/auth/actions";
import { getSessionProfile, requireRole } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";
import { safeNextPath } from "@/lib/validators/auth";
import { MAX_REPLY, MAX_REVIEW_COMMENT } from "./display";

function dbMessage(error: PostgrestError | null): string {
  if (error && ["P0001", "P0002", "42501"].includes(error.code) && error.message) return error.message;
  return "Something went wrong. Please try again.";
}

function str(fd: FormData, key: string): string {
  return String(fd.get(key) ?? "");
}

const reviewSchema = z.object({
  venue_id: z.guid(),
  rating: z.coerce
    .number({ error: "Choose a rating from 1 to 5 stars." })
    .int("Choose a rating from 1 to 5 stars.")
    .min(1, "Choose a rating from 1 to 5 stars.")
    .max(5, "Choose a rating from 1 to 5 stars."),
  comment: z.string().trim().max(MAX_REVIEW_COMMENT, "Keep the comment under 1,000 characters."),
});

/** Any signed-in user posts, or edits, their review of a venue. */
export async function submitReview(_prev: FormState, fd: FormData): Promise<FormState> {
  const values = { venue_id: str(fd, "venue_id"), rating: str(fd, "rating"), comment: str(fd, "comment") };
  const back = safeNextPath(str(fd, "return_to") || "/venues");
  const session = await getSessionProfile();
  if (!session) redirect(`/login?next=${encodeURIComponent(back)}`);

  const parsed = reviewSchema.safeParse(values);
  if (!parsed.success) {
    return { fieldErrors: z.flattenError(parsed.error).fieldErrors as Record<string, string[]>, values };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_venue_review", {
    p_venue_id: parsed.data.venue_id,
    p_rating: parsed.data.rating,
    p_comment: parsed.data.comment || undefined,
  });
  if (error) {
    refresh();
    return { error: dbMessage(error), values };
  }
  // The home page cards show the average.
  revalidatePath("/");
  redirect(`${back}${back.includes("?") ? "&" : "?"}reviewed=1`);
}

const replySchema = z.object({
  id: z.guid(),
  reply: z.string().trim().min(2, "Write a reply first.").max(MAX_REPLY, "Keep the reply under 1,000 characters."),
});

/** Owner posts (or edits) the public reply to a review. */
export async function replyToReview(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireRole("owner", "/owner/reviews");
  const values = { id: str(fd, "id"), reply: str(fd, "reply") };
  const parsed = replySchema.safeParse(values);
  if (!parsed.success) {
    return { fieldErrors: z.flattenError(parsed.error).fieldErrors as Record<string, string[]>, values };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("owner_reply_review", { p_review_id: parsed.data.id, p_reply: parsed.data.reply });
  if (error) return { error: dbMessage(error), values };
  const back = safeNextPath(str(fd, "return_to") || "/owner/reviews").replace(/[?&]replied=[^&]*/, "");
  redirect(`${back}${back.includes("?") ? "&" : "?"}replied=1#review-${parsed.data.id}`);
}

/** Admin hides or unhides a review. */
export async function setReviewHidden(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireRole("admin", "/admin/reviews");
  const id = z.guid().safeParse(str(fd, "id"));
  if (!id.success) return { error: "Review not found." };
  const hidden = str(fd, "hidden") === "true";
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_set_review_hidden", { p_review_id: id.data, p_hidden: hidden });
  if (error) {
    refresh();
    return { error: dbMessage(error) };
  }
  const back = safeNextPath(str(fd, "return_to") || "/admin/reviews").replace(/[?&]moderated=[^&]*/, "");
  redirect(`${back}${back.includes("?") ? "&" : "?"}moderated=${hidden ? "hidden" : "shown"}`);
}
