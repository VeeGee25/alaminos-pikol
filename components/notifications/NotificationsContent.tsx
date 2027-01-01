import Link from "next/link";
import { Icon } from "@/components/layout/Icon";
import { buttonClasses } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import {
  MarkAllReadForm,
  MarkReadButton,
  OpenNotificationForm,
  RowButton,
} from "@/components/notifications/NotificationControls";
import { requireUser } from "@/lib/auth/guards";
import { emailNotificationsEnabled } from "@/lib/env";
import { cn } from "@/lib/cn";
import { statusLabel } from "@/lib/bookings/status";
import { notificationAction, notificationLook, notificationTime } from "@/lib/notifications/display";
import {
  getNotificationBookings,
  getNotifications,
  type NotificationBooking,
  type NotificationRow,
} from "@/lib/notifications/queries";

const toneClasses = {
  primary: "bg-primary-light text-primary",
  pending: "bg-pending-soft text-pending",
  error: "bg-error-soft text-error",
  muted: "bg-closed-soft text-closed",
} as const;

const PAGE = 50;
const MOST = 500;

/** What has happened since the notification was sent, when that changes what to do. */
function outcome(n: NotificationRow, booking: NotificationBooking | undefined): string | null {
  if (!booking) return null;
  if (n.type === "booking_request" && booking.status !== "pending") {
    return statusLabel(booking.status, "owner");
  }
  if (n.type === "payment_due") {
    if (booking.payment_status === "paid") return "Paid";
    if (booking.payment_status === "proof_submitted") return "Proof sent";
    if (booking.payment_status === "not_applicable") return "Nothing to pay";
  }
  return null;
}

export async function NotificationsContent({
  base = "",
  searchParams,
}: {
  base?: "" | "/owner";
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { userId } = await requireUser(`${base}/notifications`);
  const shown = Math.min(MOST, Math.max(PAGE, Number((await searchParams)?.show) || PAGE));
  const items = await getNotifications(userId, shown);
  const bookings = await getNotificationBookings([
    ...new Set(
      items
        .filter((n) => n.type === "booking_request" || n.type === "payment_due")
        .flatMap((n) => (n.booking_id ? [n.booking_id] : [])),
    ),
  ]);
  const unread = items.filter((n) => !n.read_at).length;
  const now = new Date();

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">{unread > 0 ? `${unread} unread` : "You're all caught up."}</p>
        <div className="ml-auto flex flex-wrap items-center justify-end gap-x-4 gap-y-1">
          <Link href={`${base}/settings#notifications`} className="inline-flex min-h-11 items-center text-sm font-medium text-primary hover:underline">
            {emailNotificationsEnabled ? "Email and push settings" : "Push settings"}
          </Link>
          <MarkAllReadForm unread={unread} base={base} />
        </div>
      </div>

      {items.length === 0 ? (
        <Card className="space-y-2 text-center">
          <Icon name="bell" className="mx-auto h-10 w-10 text-primary" />
          <p className="font-semibold">No notifications yet</p>
          <p className="text-balance text-sm text-muted">Booking updates and reminders will show up here.</p>
        </Card>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-card border border-border bg-surface">
          {items.map((n) => {
            const look = notificationLook(n.type);
            const done = outcome(n, n.booking_id ? bookings.get(n.booking_id) : undefined);
            const cta = done ? null : notificationAction(n.type);
            return (
              <li key={n.id} className={cn(!n.read_at && "bg-primary-light/25")}>
                <OpenNotificationForm id={n.id} base={base}>
                  <RowButton
                    className="flex w-full gap-3 p-4 text-left hover:bg-primary-light/40 focus-visible:bg-primary-light/40"
                  >
                    <span
                      className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-full", toneClasses[look.tone])}
                    >
                      <Icon name={look.icon} className="h-5 w-5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-start justify-between gap-2">
                        <span className={cn("text-sm", n.read_at ? "font-medium" : "font-bold")}>{n.title}</span>
                        <span className="shrink-0 text-xs text-muted">{notificationTime(n.created_at, now)}</span>
                      </span>
                      <span className="mt-0.5 block break-words text-sm text-muted">{n.body}</span>
                      {done && (
                        <span className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-text">
                          <Icon name="check" className="h-4 w-4 text-primary" />
                          {done}
                        </span>
                      )}
                      {cta && (
                        <span className={buttonClasses({ className: "mt-3 min-h-10 px-4" })}>
                          {cta}
                          <Icon name="arrowRight" className="h-4 w-4" />
                        </span>
                      )}
                    </span>
                    {!n.read_at && (
                      <span className="mt-[3px] h-2.5 w-2.5 shrink-0 rounded-full bg-primary">
                        <span className="sr-only">Unread</span>
                      </span>
                    )}
                  </RowButton>
                </OpenNotificationForm>
                {!n.read_at && <MarkReadButton id={n.id} title={n.title} base={base} />}
              </li>
            );
          })}
        </ul>
      )}
      {items.length === shown &&
        (shown < MOST ? (
          <p className="text-center">
            <Link
              href={`${base}/notifications?show=${shown + PAGE}`}
              scroll={false}
              className="inline-flex min-h-11 items-center text-sm font-medium text-primary hover:underline"
            >
              Load older
            </Link>
          </p>
        ) : (
          <p className="text-center text-xs text-muted">Showing your latest {MOST} notifications.</p>
        ))}
    </div>
  );
}
