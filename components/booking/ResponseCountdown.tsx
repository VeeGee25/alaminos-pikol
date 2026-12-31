"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { countdownLabel } from "@/lib/bookings/status";
import { useNowSeconds } from "@/lib/hooks/useNow";
import { serverClockOffset } from "@/lib/server-clock";
import { cn } from "@/lib/cn";

/**
 * Live "4:32 left" until a pending booking's respond_by. When it reaches zero
 * the page refreshes, so the booking shows as auto-accepted.
 */
export function ResponseCountdown({
  respondBy,
  className,
  audience = "owner",
}: {
  respondBy: string;
  className?: string;
  /** The player has nothing to do: time running out confirms the booking. */
  audience?: "player" | "owner";
}) {
  const router = useRouter();
  const now = useNowSeconds();
  const deadline = Math.floor(new Date(respondBy).getTime() / 1000);
  const left = now === null ? null : deadline - now - Math.round(serverClockOffset() / 1000);
  const refreshed = useRef(false);

  useEffect(() => {
    if (left !== null && left <= 0 && !refreshed.current) {
      refreshed.current = true;
      // Give the database a moment so the refreshed page agrees.
      const t = setTimeout(() => router.refresh(), 1500);
      return () => clearTimeout(t);
    }
  }, [left, router]);

  const player = audience === "player";
  const urgent = !player && left !== null && left > 0 && left <= 60;
  // Spoken only when it changes, so screen readers hear two warnings, not every second.
  const warning = player || left === null || left <= 0 || left > 120 ? "" : urgent ? "1 minute left to respond" : "2 minutes left to respond";
  return (
    <>
      <span
        className={cn("inline-flex items-center gap-1 font-semibold tabular-nums", urgent ? "text-error" : "text-pending", className)}
        role="timer"
        aria-live="off"
      >
        {player
          ? left === null
            ? "Confirms automatically soon"
            : left > 0
              ? `Confirms automatically in ${countdownLabel(left)}`
              : "Confirming…"
          : left === null
            ? "–:––"
            : left > 0
              ? `${urgent ? "Hurry, " : ""}${countdownLabel(left)} left`
              : "Time's up"}
      </span>
      <span className="sr-only" aria-live="assertive">
        {warning}
      </span>
    </>
  );
}
