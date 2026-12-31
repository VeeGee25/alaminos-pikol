"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

/**
 * Refreshes the page when the viewer's bookings change (Supabase Realtime,
 * filtered by RLS to bookings they made or that are on their courts). Without
 * a filter, reservations taken outside the app on their courts count too.
 *
 * Phones drop the connection in the background and missed changes are not
 * replayed, so it also refreshes on return, on reconnect and on resubscribe.
 */
export function LiveBookings({ filter }: { filter?: string }) {
  const router = useRouter();
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    const supabase = createClient();
    let cancelled = false;
    let subscribed = false;
    let channel: ReturnType<typeof supabase.channel> | null = null;

    const scheduleRefresh = () => {
      clearTimeout(refreshTimer.current);
      refreshTimer.current = setTimeout(() => router.refresh(), 300);
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") scheduleRefresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", scheduleRefresh);

    supabase.auth.getSession().then(({ data }) => {
      if (cancelled || !data.session) return;
      supabase.realtime.setAuth(data.session.access_token);
      const live = supabase.channel(`bookings-live-${filter ?? "all"}`);
      // The filter names a booking column, so it only applies to bookings.
      if (!filter) {
        live.on("postgres_changes", { event: "*", schema: "public", table: "external_reservations" }, scheduleRefresh);
      }
      channel = live
        .on("postgres_changes", { event: "*", schema: "public", table: "bookings", ...(filter ? { filter } : {}) }, scheduleRefresh)
        .subscribe((status) => {
          if (status !== "SUBSCRIBED") return;
          // A second subscribe means the connection dropped and came back.
          if (subscribed) scheduleRefresh();
          subscribed = true;
        });
    });

    return () => {
      cancelled = true;
      clearTimeout(refreshTimer.current);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", scheduleRefresh);
      if (channel) supabase.removeChannel(channel);
    };
  }, [filter, router]);

  return null;
}
