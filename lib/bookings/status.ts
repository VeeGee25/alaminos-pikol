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
  pending: { label: "Waiting for venue", tone: "warning" },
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

/** The operator is neither side of the booking, so cancellations name who did it. */
const ADMIN_LABELS: Partial<Record<BookingStatus, string>> = {
  ...OWNER_LABELS,
  pending: "Waiting for owner",
  cancelled_by_owner: "Cancelled by owner",
};

export function statusLabel(status: BookingStatus, audience: "player" | "owner" | "admin" = "player"): string {
  const labels = audience === "admin" ? ADMIN_LABELS : audience === "owner" ? OWNER_LABELS : undefined;
  return labels?.[status] ?? STATUS_INFO[status].label;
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

type Named = { display_name: string | null; player: { full_name: string | null } | null };

/** The one name a booking goes by: the name it was made under, else the account's. */
export function bookingName(b: Named): string {
  return b.display_name ?? b.player?.full_name ?? "Player";
}

/** The account holder, when the booking is under a different name. */
export function bookedBy(b: Named): string | null {
  const account = b.player?.full_name ?? null;
  return b.display_name && account && account !== b.display_name ? account : null;
}

/** "1 no-show and 2 unpaid past bookings", naming only what there is; null when the history is clean. */
export function playerRecordText(
  record: { noShows: number; unpaidPast: number } | null | undefined,
  /** The booking being looked at is one of the unpaid ones. */
  countsThisOne = false,
): string | null {
  if (!record) return null;
  const parts = [
    record.noShows > 0 && `${record.noShows} ${record.noShows === 1 ? "no-show" : "no-shows"}`,
    record.unpaidPast > 0 && `${record.unpaidPast} unpaid past ${record.unpaidPast === 1 ? "booking" : "bookings"}${countsThisOne ? " (including this one)" : ""}`,
  ].filter(Boolean);
  return parts.length ? parts.join(" and ") : null;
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

/** The player's badge: once confirmed, a booking also says whether it has started or finished. */
export function playerStatus(
  status: BookingStatus,
  startsAt: string | Date,
  endsAt: string | Date,
  isNoShow: boolean,
  now: Date = new Date(),
): { label: string; tone: Tone } {
  if (status === "accepted" || status === "auto_accepted") {
    if (isNoShow) return { label: "No-show", tone: "error" };
    if (new Date(endsAt).getTime() <= now.getTime()) return { label: "Played", tone: "neutral" };
    if (new Date(startsAt).getTime() <= now.getTime()) return { label: "Playing now", tone: "success" };
  }
  return STATUS_INFO[status];
}

/** How long an unrecorded cash payment keeps being asked for: many venues never mark cash in the app. */
const CASH_REMINDER_DAYS = 7;

/** A finished game the player still has to pay for. */
export function paymentOwed(
  b: {
    status: BookingStatus;
    respond_by: string | null;
    ends_at: string;
    payment_method: PaymentMethod;
    payment_status: PaymentStatus;
    total_amount: number;
    is_no_show: boolean;
  },
  now: Date = new Date(),
): boolean {
  const status = effectiveStatus(b.status, b.respond_by, now);
  if (status !== "accepted" && status !== "auto_accepted") return false;
  if (b.payment_status !== "unpaid" || b.is_no_show || Number(b.total_amount) <= 0) return false;
  const since = now.getTime() - new Date(b.ends_at).getTime();
  if (since < 0) return false;
  return b.payment_method === "gcash_qr" || since <= CASH_REMINDER_DAYS * 86_400_000;
}

/** bookingTimeLabel for the player's own pages: "Today" and "Tomorrow", and the year on games from an earlier one. */
export function playerTimeLabel(startsAt: string | Date, endsAt: string | Date, now: Date = new Date()): string {
  const label = bookingTimeLabel(startsAt, endsAt);
  const day = manilaDateString(startsAt);
  const rest = label.slice(label.indexOf(" · "));
  if (day === manilaDateString(now)) return `Today${rest}`;
  if (day === manilaDateString(new Date(now.getTime() + 86_400_000))) return `Tomorrow${rest}`;
  const year = day.slice(0, 4);
  return year >= manilaDateString(now).slice(0, 4) ? label : label.replace(" · ", `, ${year} · `);
}

/** The owner's badge: like the player's, it says whether a confirmed game has started, finished or was missed. */
export function ownerStatus(
  status: BookingStatus,
  startsAt: string | Date,
  endsAt: string | Date,
  isNoShow: boolean,
  now: Date = new Date(),
): { label: string; tone: Tone } {
  if (status === "accepted" || status === "auto_accepted") {
    if (isNoShow || new Date(startsAt).getTime() <= now.getTime()) return playerStatus(status, startsAt, endsAt, isNoShow, now);
  }
  return { label: statusLabel(status, "owner"), tone: statusTone(status) };
}

/** Money the player has sent, or the venue has recorded, for a booking. */
export function moneySent(paymentStatus: PaymentStatus): boolean {
  return paymentStatus === "paid" || paymentStatus === "proof_submitted";
}

/** A cancelled booking that money already changed hands for: both sides keep the record. */
export function cancelledWithMoney(status: BookingStatus, paymentStatus: PaymentStatus): boolean {
  return (status === "cancelled_by_owner" || status === "cancelled_by_player") && moneySent(paymentStatus);
}

/**
 * What an owner's cancel would do now (mirrors public.owner_cancel_booking): a
 * game with a full hour behind it ends at the start of the current hour and
 * those hours stay charged; anything else is cancelled outright.
 */
export function ownerCancelOutcome(
  startsAt: string | Date,
  breakdown: unknown,
  now: Date = new Date(),
): { endsEarly: false } | { endsEarly: true; cut: Date; hours: number; charged: number } {
  // Manila is a whole number of hours from UTC, so the hour boundaries match.
  const cut = new Date(Math.floor(now.getTime() / 3600_000) * 3600_000);
  const hours = Math.round((cut.getTime() - new Date(startsAt).getTime()) / 3600_000);
  if (hours <= 0) return { endsEarly: false };
  const charged = parseBreakdown(breakdown)
    .slice(0, hours)
    .reduce((sum, line) => sum + line.rate, 0);
  return { endsEarly: true, cut, hours, charged };
}
