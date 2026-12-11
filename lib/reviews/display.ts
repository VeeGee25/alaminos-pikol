/**
 * Review rules and labels shared by server and client code.
 * Mirrors public.submit_review.
 */
import type { BookingStatus, PaymentStatus } from "../bookings/status";

export const MAX_REVIEW_COMMENT = 1000;
export const MAX_REPLY = 1000;

export const RATING_WORDS: Record<number, string> = {
  1: "Poor",
  2: "Fair",
  3: "Good",
  4: "Very good",
  5: "Excellent",
};

/** "4.3" from 4.25 (one decimal), or null when there are no ratings. */
export function formatRating(avg: number | string | null | undefined): string | null {
  if (avg === null || avg === undefined || avg === "") return null;
  const n = Number(avg);
  return Number.isFinite(n) ? n.toFixed(1) : null;
}

/** "12 reviews", "1 review", "No reviews yet". */
export function reviewCountLabel(count: number | null | undefined): string {
  const n = count ?? 0;
  if (n === 0) return "No reviews yet";
  return `${n} ${n === 1 ? "review" : "reviews"}`;
}

export type ReviewEligibility = "can_review" | "reviewed" | "not_yet" | "no_show" | "none";

/**
 * Whether the booker can review this booking's venue: confirmed, ended, not
 * a no-show, and not their own Open Play booking (payment not_applicable).
 */
export function reviewEligibility(
  b: { status: BookingStatus; endsAt: string | Date; isNoShow: boolean; paymentStatus: PaymentStatus; hasReview: boolean },
  now: Date = new Date(),
): ReviewEligibility {
  if (b.hasReview) return "reviewed";
  if (b.status !== "accepted" && b.status !== "auto_accepted") return "none";
  if (b.paymentStatus === "not_applicable") return "none";
  if (new Date(b.endsAt).getTime() > now.getTime()) return "not_yet";
  if (b.isNoShow) return "no_show";
  return "can_review";
}

/** Sort key for search: rated venues first (highest first), unrated last. */
export function ratingSortValue(avg: number | null | undefined): number {
  return avg === null || avg === undefined ? -1 : Number(avg);
}
