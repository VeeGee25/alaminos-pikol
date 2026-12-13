/**
 * Booking status helpers shared by server and client code.
 * Mirrors public.effective_booking_status: a pending booking whose 5-minute
 * window has passed counts as auto-accepted even before the cron job runs.
 */
import type { Database } from "../supabase/database.types";
import { formatManila, manilaDateString } from "../time";

export type BookingStatus = Database["public"]["Enums"]["booking_status"];
export type PaymentMethod = Database["public"]["Enums"]["payment_method"];
export type PaymentStatus = Database["public"]["Enums"]["payment_status"];

export const LIVE_STATUSES: BookingStatus[] = ["pending", "accepted", "auto_accepted"];
export const ENDED_STATUSES: BookingStatus[] = ["rejected", "cancelled_by_player", "cancelled_by_owner"];

export function effectiveStatus(
  status: BookingStatus,
  respondBy: string | Date | null,
  now: Date = new Date(),
): BookingStatus {
  if (status === "pending" && respondBy && new Date(respondBy).getTime() <= now.getTime()) return "auto_accepted";
  return status;
}

type Tone = "neutral" | "success" | "warning" | "error" | "accent";

const STATUS_INFO: Record<BookingStatus, { label: string; tone: Tone }> = {
  pending: { label: "Waiting for owner", tone: "warning" },
  accepted: { label: "Confirmed", tone: "success" },
  auto_accepted: { label: "Confirmed", tone: "success" },
  rejected: { label: "Declined", tone: "error" },
  cancelled_by_player: { label: "Cancelled by you", tone: "neutral" },
  cancelled_by_owner: { label: "Cancelled by venue", tone: "error" },
};

/** Labels from the owner's point of view where they differ. */
const OWNER_LABELS: Partial<Record<BookingStatus, string>> = {
  pending: "Needs response",
  auto_accepted: "Auto-accepted",
  accepted: "Accepted",
  rejected: "Rejected",
  cancelled_by_player: "Cancelled by player",
  cancelled_by_owner: "Cancelled by you",
};

export function statusLabel(status: BookingStatus, audience: "player" | "owner" = "player"): string {
  return (audience === "owner" && OWNER_LABELS[status]) || STATUS_INFO[status].label;
}

export function statusTone(status: BookingStatus): Tone {
  return STATUS_INFO[status].tone;
}

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  gcash_qr: "GCash / QR Ph",
  pay_at_venue: "Pay at the venue",
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  unpaid: "Unpaid",
  proof_submitted: "Proof sent",
  paid: "Paid",
  not_applicable: "Not applicable",
};

/** Mobile countdown text, e.g. 272 → "4:32". */
export function countdownLabel(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/**
 * "Mon, Dec 15 · 4 PM – 6 PM", or with the end date when the booking crosses
 * midnight: "Fri, Dec 19 · 11 PM – Sat 1 AM".
 */
export function bookingTimeLabel(startsAt: string | Date, endsAt: string | Date): string {
  const sameDay = manilaDateString(startsAt) === manilaDateString(new Date(new Date(endsAt).getTime() - 1));
  const start = formatManila(startsAt, "EEE, MMM d · h a");
  const end = sameDay ? formatManila(endsAt, "h a") : formatManila(endsAt, "EEE h a");
  return `${start} – ${end}`;
}

export function hoursLabel(hours: number): string {
  return hours === 1 ? "1 hour" : `${hours} hours`;
}

export interface PriceLine {
  start: string;
  rate: number;
}

/** Parse the stored price_breakdown jsonb. */
export function parseBreakdown(value: unknown): PriceLine[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((v) =>
    v && typeof v === "object" && "start" in v && "rate" in v
      ? [{ start: String((v as { start: unknown }).start), rate: Number((v as { rate: unknown }).rate) }]
      : [],
  );
}

/** Collapse consecutive hours with the same rate: "4 PM–5 PM · 1 hr × ₱200". */
export function groupBreakdown(lines: PriceLine[]): Array<{ from: string; to: string; hours: number; rate: number }> {
  const groups: Array<{ from: string; to: string; hours: number; rate: number }> = [];
  for (const line of lines) {
    const end = new Date(new Date(line.start).getTime() + 3600_000).toISOString();
    const last = groups.at(-1);
    if (last && last.rate === line.rate && new Date(last.to).getTime() === new Date(line.start).getTime()) {
      last.to = end;
      last.hours += 1;
    } else {
      groups.push({ from: line.start, to: end, hours: 1, rate: line.rate });
    }
  }
  return groups;
}

export type CancelReason = Database["public"]["Enums"]["cancel_reason"];

export const CANCEL_REASON_LABELS: Record<CancelReason, string> = {
  rain: "Rain",
  maintenance: "Maintenance",
  private_event: "Private event",
  emergency: "Emergency",
  other: "Other",
};

export type PlayerCancelState =
  | { kind: "can_cancel"; until: Date | null }
  | { kind: "too_late"; cutoffAt: Date }
  | { kind: "no_cancellation" }
  | { kind: "not_cancellable" };

/**
 * Mirrors public.player_cancel_booking: a request still waiting for the owner
 * can be cancelled until it starts; a confirmed booking until
 * starts_at - cutoff hours, or never when the venue's cutoff is -1 (no
 * cancellation). `until` is null for pending requests.
 */
export function playerCancelState(
  status: BookingStatus,
  startsAt: string | Date,
  cutoffHours: number,
  now: Date = new Date(),
): PlayerCancelState {
  const start = new Date(startsAt).getTime();
  if (start <= now.getTime()) return { kind: "not_cancellable" };
  if (status === "pending") return { kind: "can_cancel", until: null };
  if (status !== "accepted" && status !== "auto_accepted") return { kind: "not_cancellable" };
  if (cutoffHours < 0) return { kind: "no_cancellation" };
  const cutoffAt = new Date(start - cutoffHours * 3600_000);
  return now.getTime() <= cutoffAt.getTime() ? { kind: "can_cancel", until: cutoffAt } : { kind: "too_late", cutoffAt };
}

export const PAYMENT_STATUS_TONES: Record<PaymentStatus, Tone> = {
  unpaid: "warning",
  proof_submitted: "accent",
  paid: "success",
  not_applicable: "neutral",
};

/**
 * Where the player is with paying (mirrors public.submit_payment_proof):
 *   none          nothing to pay (declined/cancelled, or no payment)
 *   after_game    confirmed or requested, pay once it starts
 *   pay_at_venue  pay in cash at the venue
 *   send_proof    GCash booking that has started and is unpaid
 *   waiting       proof sent, the venue hasn't confirmed yet
 *   paid          done
 */
export type PlayerPaymentStep = "none" | "after_game" | "pay_at_venue" | "send_proof" | "waiting" | "paid";

export function playerPaymentStep(
  status: BookingStatus,
  method: PaymentMethod,
  paymentStatus: PaymentStatus,
  startsAt: string | Date,
  now: Date = new Date(),
): PlayerPaymentStep {
  if (status === "pending") return "after_game";
  if (status !== "accepted" && status !== "auto_accepted") return "none";
  if (paymentStatus === "not_applicable") return "none";
  if (paymentStatus === "paid") return "paid";
  if (paymentStatus === "proof_submitted") return "waiting";
  if (method === "pay_at_venue") return "pay_at_venue";
  return new Date(startsAt).getTime() <= now.getTime() ? "send_proof" : "after_game";
}
