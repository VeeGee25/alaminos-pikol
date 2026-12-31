"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ResponseCountdown } from "@/components/booking/ResponseCountdown";
import { Icon } from "@/components/layout/Icon";
import { chime, unlockChime } from "@/lib/chime";
import { setPendingCount } from "@/lib/owner/pending-count";
import { setServerNow } from "@/lib/server-clock";
import { createClient } from "@/lib/supabase/client";

interface Waiting {
  id: string;
  respond_by: string;
}

/**
 * Shown on every owner page: stays until each request is answered or its time
 * runs out, and plays a sound for a new one.
 */
export function RequestAlert({ ownerId, serverNow }: { ownerId: string; serverNow: number }) {
  const pathname = usePathname();
  const tab = useSearchParams().get("tab");
  const [waiting, setWaiting] = useState<Waiting[]>([]);
  const [offline, setOffline] = useState(false);

  // Sticky things lower on the page sit under the bar, not behind it.
  const measure = useCallback((bar: HTMLDivElement | null) => {
    if (!bar) return;
    const root = document.documentElement.style;
    root.setProperty("--alert-h", `${bar.offsetHeight}px`);
    return () => {
      root.removeProperty("--alert-h");
    };
  }, []);

  useEffect(() => {
    setServerNow(serverNow);
  }, [serverNow]);

  useEffect(() => {
    window.addEventListener("pointerdown", unlockChime, { once: true });
    window.addEventListener("keydown", unlockChime, { once: true });
    return () => {
      window.removeEventListener("pointerdown", unlockChime);
      window.removeEventListener("keydown", unlockChime);
    };
  }, []);

  useEffect(() => {
    const supabase = createClient();
    let cancelled = false;
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let expiry: ReturnType<typeof setTimeout> | undefined;
    // Null until the first load, so requests already waiting don't ring.
    let seen: Set<string> | null = null;

    const load = async () => {
      const { data, error } = await supabase
        .from("bookings")
        .select("id, respond_by, court:courts!inner(venue:venues!inner(owner_id))")
        .eq("court.venue.owner_id", ownerId)
        .eq("status", "pending")
        .gt("respond_by", new Date().toISOString())
        .order("respond_by");
      if (cancelled || error) return;
      const rows = data.filter((r): r is typeof r & Waiting => r.respond_by !== null);
      if (seen && rows.some((r) => !seen!.has(r.id))) chime();
      seen = new Set(rows.map((r) => r.id));
      setWaiting(rows);
      setPendingCount(rows.length);
      clearTimeout(expiry);
      if (rows.length) expiry = setTimeout(load, Math.max(1000, Date.parse(rows[0].respond_by) - Date.now() + 1500));
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") void load();
    };
    const onOffline = () => setOffline(true);
    const onOnline = () => void load();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("offline", onOffline);
    window.addEventListener("online", onOnline);

    supabase.auth.getSession().then(({ data }) => {
      if (cancelled || !data.session) return;
      supabase.realtime.setAuth(data.session.access_token);
      void load();
      channel = supabase
        .channel("owner-requests")
        .on("postgres_changes", { event: "*", schema: "public", table: "bookings" }, () => void load())
        .subscribe((status) => {
          if (cancelled) return;
          setOffline(status !== "SUBSCRIBED");
          if (status === "SUBSCRIBED") void load();
        });
    });

    return () => {
      cancelled = true;
      clearTimeout(expiry);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("online", onOnline);
      if (channel) supabase.removeChannel(channel);
    };
  }, [ownerId]);

  // Hidden where the requests are already on screen: home, the Requests tab, and a lone request's own page.
  const first = waiting[0] ? `/owner/bookings/${waiting[0].id}` : "";
  const onScreen =
    pathname === "/owner" || (pathname === "/owner/bookings" && !tab) || (pathname === first && waiting.length === 1);
  const showBar = waiting.length > 0 && !onScreen;
  const label = waiting.length === 1 ? "1 booking request waiting" : `${waiting.length} booking requests waiting`;

  return (
    <>
      <p role="status" className="sr-only">
        {waiting.length > 0 ? label : ""}
      </p>
      {offline && (
        <p role="status" className="bg-pending-soft px-4 py-2 text-center text-sm font-medium text-pending">
          Reconnecting. New requests may not show until the connection is back.
        </p>
      )}
      {showBar && (
        <div ref={measure} className="sticky top-0 z-30 flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-pending/30 bg-pending-soft px-4 py-2 shadow-sm sm:px-6 lg:px-8">
          <Icon name="bell" className="h-5 w-5 shrink-0 text-pending" />
          <p className="min-w-0 flex-1 text-sm font-semibold text-pending">
            {label}
            <ResponseCountdown respondBy={waiting[0].respond_by} className="ml-2" />
          </p>
          <Link
            href={pathname === first ? "/owner/bookings" : first}
            className="inline-flex min-h-11 items-center rounded-full bg-primary px-5 text-sm font-semibold text-on-primary hover:bg-primary-hover"
          >
            Review
          </Link>
        </div>
      )}
    </>
  );
}
