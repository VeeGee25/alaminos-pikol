"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Icon } from "@/components/layout/Icon";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/cn";
import { notificationAction, type NotificationType } from "@/lib/notifications/display";
import { LinkButton } from "@/components/ui/Button";

interface Props {
  userId: string;
  initialCount: number;
}

/**
 * Header bell with the unread count. Stays live through Realtime (RLS limits
 * the feed to the viewer's own rows) and shows a short toast for new ones.
 */
export function NotificationBell({ userId, initialCount }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const [count, setCount] = useState(initialCount);
  const [seenInitial, setSeenInitial] = useState(initialCount);
  const [toast, setToast] = useState<{ title: string; link: string | null; body: string | null; cta: string | null } | null>(null);

  // A server render (e.g. after "Mark all as read") brings a fresh count.
  if (seenInitial !== initialCount) {
    setSeenInitial(initialCount);
    setCount(initialCount);
  }

  useEffect(() => {
    const supabase = createClient();
    let cancelled = false;
    let channel: ReturnType<typeof supabase.channel> | null = null;

    const recount = async () => {
      const { count: n } = await supabase
        .from("notifications")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId)
        .is("read_at", null);
      if (!cancelled && typeof n === "number") setCount(n);
    };

    supabase.auth.getSession().then(({ data }) => {
      if (cancelled || !data.session) return;
      supabase.realtime.setAuth(data.session.access_token);
      channel = supabase
        .channel(`notifications-${userId}`)
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` },
          (payload) => {
            void recount();
            if (payload.eventType !== "INSERT") return;
            const row = payload.new as { title: string; body: string; link: string | null; type: NotificationType };
            if (window.location.pathname.endsWith("/notifications")) {
              router.refresh();
              return;
            }
            // Owner pages have their own request bar and sound.
            if (row.type === "booking_request" && /^\/owner(\/|$)/.test(window.location.pathname)) return;
            const cta = notificationAction(row.type);
            setToast({ title: row.title, link: row.link, body: cta ? row.body : null, cta });
          },
        )
        .subscribe();
    });

    return () => {
      cancelled = true;
      if (channel) supabase.removeChannel(channel);
    };
  }, [userId, router]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 7000);
    return () => clearTimeout(t);
  }, [toast]);

  // Owners stay inside their dashboard.
  const home = /^\/owner(\/|$)/.test(pathname) ? "/owner/notifications" : "/notifications";
  const active = pathname === home;
  const label = count > 0 ? `Notifications, ${count} unread` : "Notifications";

  return (
    <>
      <Link
        href={home}
        aria-label={label}
        aria-current={active ? "page" : undefined}
        className={cn(
          "relative inline-flex h-11 w-11 items-center justify-center rounded-full hover:bg-primary-light",
          active ? "text-primary" : "text-muted hover:text-text",
        )}
      >
        <Icon name="bell" className="h-6 w-6" />
        {count > 0 && (
          <span
            aria-hidden="true"
            className="absolute right-1 top-1 min-w-5 rounded-full bg-error px-1 text-center text-xs font-bold leading-5 text-on-primary"
          >
            {count > 99 ? "99+" : count}
          </span>
        )}
      </Link>
      {toast && (
        <div
          role="status"
          className="fixed inset-x-4 top-20 z-50 mx-auto flex max-w-md items-center gap-3 rounded-xl border border-border bg-surface px-4 py-3 text-sm shadow-lg"
        >
          <Icon name="bell" className="h-5 w-5 shrink-0 text-primary" />
          <div className="min-w-0 flex-1">
            <Link
              href={toast.link ?? home}
              onClick={() => setToast(null)}
              className="inline-flex min-h-11 items-center font-semibold hover:underline"
            >
              {toast.title}
            </Link>
            {toast.body && <p className="mt-0.5 text-muted">{toast.body}</p>}
            {toast.cta && (
              <LinkButton
                href={toast.link ?? home}
                onClick={() => setToast(null)}
                className="mt-2 px-4"
              >
                {toast.cta}
              </LinkButton>
            )}
          </div>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss"
            className="inline-flex h-11 w-11 items-center justify-center rounded-full text-muted hover:bg-primary-light"
          >
            <Icon name="x" className="h-4 w-4" />
          </button>
        </div>
      )}
    </>
  );
}
