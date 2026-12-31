"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { LiveBookings } from "@/components/booking/LiveBookings";
import { createClient } from "@/lib/supabase/client";

/** Published for Realtime by the admin_realtime migration. */
const TABLES = ["profiles", "venues", "courts", "reviews", "owner_applications", "problem_reports"];
const EVERY_MS = 15_000;
/** With Realtime connected the timer is only a safety net. */
const LIVE_EVERY_MS = 60_000;

/**
 * Keeps the admin pages current. Changes arrive over Realtime (bookings on their
 * own channel). The page also re-reads on a timer and when the tab comes back
 * into view, which covers a database that doesn't publish these tables yet.
 */
export function LiveAdminData() {
  const router = useRouter();

  useEffect(() => {
    const supabase = createClient();
    let cancelled = false;
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let pending: ReturnType<typeof setTimeout> | undefined;
    let timer: ReturnType<typeof setInterval> | undefined;

    const scheduleRefresh = () => {
      clearTimeout(pending);
      pending = setTimeout(() => router.refresh(), 300);
    };
    const refreshIfVisible = () => {
      if (document.visibilityState === "visible") router.refresh();
    };

    timer = setInterval(refreshIfVisible, EVERY_MS);
    supabase.auth.getSession().then(({ data }) => {
      if (cancelled || !data.session) return;
      supabase.realtime.setAuth(data.session.access_token);
      const live = supabase.channel("admin-live");
      for (const table of TABLES) {
        live.on("postgres_changes", { event: "*", schema: "public", table }, scheduleRefresh);
      }
      channel = live.subscribe((status) => {
        clearInterval(timer);
        timer = setInterval(refreshIfVisible, status === "SUBSCRIBED" ? LIVE_EVERY_MS : EVERY_MS);
      });
    });

    document.addEventListener("visibilitychange", refreshIfVisible);
    return () => {
      cancelled = true;
      clearTimeout(pending);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refreshIfVisible);
      if (channel) supabase.removeChannel(channel);
    };
  }, [router]);

  return <LiveBookings />;
}
