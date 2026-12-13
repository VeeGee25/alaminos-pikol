import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/auth/RoleGate";
import { Icon } from "@/components/layout/Icon";
import { buttonClasses } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { requireUser } from "@/lib/auth/guards";
import { emailNotificationsEnabled } from "@/lib/env";
import { cn } from "@/lib/cn";
import { markAllNotificationsRead, openNotification } from "@/lib/notifications/actions";
import { notificationAction, notificationLook, notificationTime } from "@/lib/notifications/display";
import { getNotifications } from "@/lib/notifications/queries";

export const metadata: Metadata = { title: "Notifications" };

const toneClasses = {
  primary: "bg-primary-light text-primary",
  pending: "bg-pending-soft text-pending",
  error: "bg-error-soft text-error",
  muted: "bg-closed-soft text-closed",
} as const;

async function NotificationsContent() {
  const { userId } = await requireUser("/notifications");
  const items = await getNotifications(userId, 50);
  const unread = items.filter((n) => !n.read_at).length;
  const now = new Date();

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">
          {unread > 0 ? `${unread} unread` : "You're all caught up."}{" "}
          <Link href="/settings#notifications" className="font-medium text-primary hover:underline">
            {emailNotificationsEnabled ? "Email and push settings" : "Push settings"}
          </Link>
        </p>
        {unread > 0 && (
          <form action={markAllNotificationsRead}>
            <SubmitButton variant="secondary" pendingText="Marking…">
              Mark all as read
            </SubmitButton>
          </form>
        )}
      </div>

      {items.length === 0 ? (
        <Card className="space-y-2 text-center">
          <Icon name="bell" className="mx-auto h-10 w-10 text-primary" />
          <p className="font-semibold">No notifications yet</p>
          <p className="text-sm text-muted">Booking updates and reminders will show up here.</p>
        </Card>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-card border border-border bg-surface">
          {items.map((n) => {
            const look = notificationLook(n.type);
            const cta = notificationAction(n.type);
            return (
              <li key={n.id}>
                <form action={openNotification}>
                  <input type="hidden" name="id" value={n.id} />
                  <button
                    type="submit"
                    className={cn(
                      "flex w-full gap-3 p-4 text-left hover:bg-primary-light/40 focus-visible:bg-primary-light/40",
                      !n.read_at && "bg-primary-light/25",
                    )}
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
                      <span className="mt-0.5 block text-sm text-muted">{n.body}</span>
                      {cta && (
                        <span className={buttonClasses({ className: "mt-3 min-h-10 px-4" })}>
                          {cta}
                          <Icon name="arrowRight" className="h-4 w-4" />
                        </span>
                      )}
                    </span>
                    {!n.read_at && (
                      <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-primary">
                        <span className="sr-only">Unread</span>
                      </span>
                    )}
                  </button>
                </form>
              </li>
            );
          })}
        </ul>
      )}
      {items.length === 50 && <p className="text-center text-xs text-muted">Showing your latest 50 notifications.</p>}
    </div>
  );
}

export default function NotificationsPage() {
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="text-2xl font-bold">Notifications</h1>
      <Suspense fallback={<PageSkeleton />}>
        <NotificationsContent />
      </Suspense>
    </div>
  );
}
