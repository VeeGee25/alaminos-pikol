"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

/**
 * Refreshes the page when the viewer's bookings change (Supabase Realtime,
 * filtered by RLS to bookings they made or that are on their courts). Without
 * a filter, reservations taken outside the app on their courts count too.
 *
 * With `alertOnRequest`, a new pending request also plays a short chime and
 * shows a toast (owner dashboard).
 */
export function LiveBookings({ filter, alertOnRequest = false }: { filter?: string; alertOnRequest?: boolean }) {
  const router = useRouter();
  const [toast, setToast] = useState<string | null>(null);
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    const supabase = createClient();
    let cancelled = false;
    let channel: ReturnType<typeof supabase.channel> | null = null;

    const scheduleRefresh = () => {
      clearTimeout(refreshTimer.current);
      refreshTimer.current = setTimeout(() => router.refresh(), 300);
    };

    supabase.auth.getSession().then(({ data }) => {
      if (cancelled || !data.session) return;
      supabase.realtime.setAuth(data.session.access_token);
      const live = supabase.channel(`bookings-live-${filter ?? "all"}`);
      // The filter names a booking column, so it only applies to bookings.
      if (!filter) {
        live.on("postgres_changes", { event: "*", schema: "public", table: "external_reservations" }, scheduleRefresh);
      }
      channel = live
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "bookings", ...(filter ? { filter } : {}) },
          (payload) => {
            if (alertOnRequest && payload.eventType === "INSERT" && (payload.new as { status?: string }).status === "pending") {
              setToast("New booking request. You have 5 minutes to respond.");
              chime();
            }
            scheduleRefresh();
          },
        )
        .subscribe();
    });

    return () => {
      cancelled = true;
      clearTimeout(refreshTimer.current);
      if (channel) supabase.removeChannel(channel);
    };
  }, [filter, alertOnRequest, router]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 8000);
    return () => clearTimeout(t);
  }, [toast]);

  if (!toast) return null;
  return (
    <div
      role="status"
      className="fixed inset-x-4 top-20 z-50 mx-auto flex max-w-md items-center gap-3 rounded-xl border border-pending/30 bg-pending-soft px-4 py-3 text-sm font-semibold text-pending shadow-lg"
    >
      <span aria-hidden="true">🔔</span>
      <span className="flex-1">{toast}</span>
      <button type="button" onClick={() => setToast(null)} className="rounded px-2 text-pending hover:underline">
        Dismiss
      </button>
    </div>
  );
}

/** Two short tones via Web Audio (no asset). Browsers may block it until the page has had a click. */
function chime() {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    [880, 1175].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = freq;
      osc.type = "sine";
      const t = ctx.currentTime + i * 0.18;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.18);
    });
    setTimeout(() => ctx.close(), 800);
  } catch {
    /* sound is best-effort */
  }
}
