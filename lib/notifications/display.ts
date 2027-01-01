import type { IconName } from "../../components/layout/Icon";
import type { Database } from "../supabase/database.types";
import { formatManila, manilaDateString } from "../time";

export type NotificationType = Database["public"]["Enums"]["notification_type"];

type Tone = "primary" | "pending" | "error" | "muted";

/** Icon and tone for a notification in the list. */
export function notificationLook(type: NotificationType): { icon: IconName; tone: Tone } {
  switch (type) {
    case "booking_request":
    case "application_submitted":
    case "payment_proof_submitted":
    case "problem_reported":
      return { icon: "bell", tone: "pending" };
    case "booking_accepted":
    case "booking_auto_accepted":
    case "payment_confirmed":
    case "application_approved":
      return { icon: "check", tone: "primary" };
    case "booking_rejected":
    case "booking_cancelled_by_player":
    case "booking_cancelled_by_owner":
    case "payment_rejected":
    case "open_play_cancelled":
    case "open_play_removed":
    case "application_rejected":
    case "venue_suspended":
    case "venue_deleted":
      return { icon: "x", tone: "error" };
    case "venue_restored":
      return { icon: "store", tone: "primary" };
    case "payment_due":
      return { icon: "wallet", tone: "pending" };
    case "booking_reminder":
      return { icon: "clock", tone: "primary" };
    case "booking_window_opened":
      return { icon: "calendar", tone: "primary" };
    case "open_play_joined":
    case "open_play_left":
    case "open_play_full":
    case "open_play_updated":
      return { icon: "users", tone: "primary" };
    case "review_new":
      return { icon: "star", tone: "primary" };
    default:
      return { icon: "bell", tone: "muted" };
  }
}

/** A call to action shown as a button on the notification (it opens the notification's link). */
export function notificationAction(type: NotificationType): string | null {
  if (type === "payment_due") return "Pay now";
  return type === "booking_window_opened" ? "Book now" : null;
}

/** "Just now", "5 min ago", "3 h ago", "Yesterday, 4:05 PM", "Dec 2, 4:05 PM". */
export function notificationTime(createdAt: string, now: Date): string {
  const at = new Date(createdAt);
  const minutes = Math.floor((now.getTime() - at.getTime()) / 60_000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 6 * 60) return `${Math.floor(minutes / 60)} h ago`;
  const today = manilaDateString(now);
  const yesterday = manilaDateString(new Date(now.getTime() - 86_400_000));
  const day = manilaDateString(at);
  if (day === today) return `Today, ${formatManila(at, "h:mm a")}`;
  if (day === yesterday) return `Yesterday, ${formatManila(at, "h:mm a")}`;
  return formatManila(at, "MMM d, h:mm a");
}
