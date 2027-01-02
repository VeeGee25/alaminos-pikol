"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Icon } from "@/components/layout/Icon";
import type { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/cn";
import { notificationAction, type NotificationType } from "@/lib/notifications/display";
import { buttonClasses } from "@/components/ui/Button";
import { OpenNotificationForm, RowButton } from "@/components/notifications/NotificationControls";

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
  const [toast, setToast] = useState<{ id: string; title: string; body: string | null; cta: string | null; more: number } | null>(null);
  // Held while someone is reading or reaching for it.
  const [held, setHeld] = useState(false);

  function dismiss() {
    setToast(null);
    setHeld(false);
  }

  // Opening the pop-up (or going anywhere else) puts it away.
  const [seenPath, setSeenPath] = useState(pathname);
  if (seenPath !== pathname) {
    setSeenPath(pathname);
    dismiss();
  }

  // A server render (e.g. after "Mark all as read") brings a fresh count.
  if (seenInitial !== initialCount) {
    setSeenInitial(initialCount);
    setCount(initialCount);
  }

  useEffect(() => {
    let cancelled = false;
    let disconnect: (() => void) | undefined;

    // The Supabase client is large and this bell is in the site header, so it is
    // imported here: signed-out visitors never download it.
    const connect = (supabase: ReturnType<typeof createClient>) => {
      let channel: ReturnType<typeof supabase.channel> | null = null;
      disconnect = () => {
        if (channel) supabase.removeChannel(channel);
      };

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
              const row = payload.new as { id: string; title: string; body: string; type: NotificationType };
              if (window.location.pathname.endsWith("/notifications")) {
                router.refresh();
                return;
              }
              // Owner pages have their own request bar and sound.
              if (row.type === "booking_request" && /^\/owner(\/|$)/.test(window.location.pathname)) return;
              const cta = notificationAction(row.type);
              setToast((prev) => ({
                id: row.id,
                title: row.title,
                body: cta ? row.body : null,
                cta,
                more: prev ? prev.more + 1 : 0,
              }));
            },
          )
          .subscribe();
      });
    };

    void import("@/lib/supabase/client")
      .then((m) => {
        if (!cancelled) connect(m.createClient());
      })
      // Offline or a stale deploy: the count from the server stays.
      .catch(() => undefined);

    return () => {
      cancelled = true;
      disconnect?.();
    };
  }, [userId, router]);

  // One with a button stays until it is used or dismissed.
  useEffect(() => {
    if (!toast || toast.cta || held) return;
    const t = setTimeout(() => setToast(null), 7000);
    return () => clearTimeout(t);
  }, [toast, held]);

  // Owners stay inside their dashboard.
  const base = /^\/owner(\/|$)/.test(pathname) ? "/owner" : "";
  const home = `${base}/notifications`;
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
      {/* Always in the page, so screen readers announce what arrives in it. */}
      <div role="status" className="fixed inset-x-4 top-20 z-50 mx-auto max-w-md">
        {toast && (
          <div
            onPointerEnter={() => setHeld(true)}
            onPointerLeave={() => setHeld(false)}
            onFocus={() => setHeld(true)}
            onBlur={() => setHeld(false)}
            className="flex items-center gap-3 rounded-xl border border-border bg-surface px-4 py-3 text-sm shadow-lg"
          >
            <Icon name="bell" className="h-5 w-5 shrink-0 text-primary" />
            <OpenNotificationForm key={toast.id} id={toast.id} base={base} className="min-w-0 flex-1">
              <RowButton className="block min-h-11 w-full text-left">
                <span className="block font-semibold">{toast.title}</span>
                {toast.body && <span className="mt-0.5 block break-words text-muted">{toast.body}</span>}
                {toast.cta && <span className={buttonClasses({ className: "mt-2 px-4" })}>{toast.cta}</span>}
              </RowButton>
              {toast.more > 0 && (
                <Link href={home} onClick={dismiss} className="inline-flex min-h-11 items-center font-medium text-primary hover:underline">
                  +{toast.more} more
                </Link>
              )}
            </OpenNotificationForm>
            <button
              type="button"
              onClick={dismiss}
              aria-label="Dismiss"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted hover:bg-primary-light"
            >
              <Icon name="x" className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
    </>
  );
}
