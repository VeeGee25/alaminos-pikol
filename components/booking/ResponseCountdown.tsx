"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { countdownLabel } from "@/lib/bookings/status";
import { useNowSeconds } from "@/lib/hooks/useNow";
import { cn } from "@/lib/cn";

/**
 * Live "4:32 left" until a pending booking's respond_by. When it reaches zero
 * the page refreshes, so the booking shows as auto-accepted.
 */
export function ResponseCountdown({ respondBy, className }: { respondBy: string; className?: string }) {
  const router = useRouter();
  const now = useNowSeconds();
  const deadline = Math.floor(new Date(respondBy).getTime() / 1000);
  const left = now === null ? null : deadline - now;
  const refreshed = useRef(false);

  useEffect(() => {
    if (left !== null && left <= 0 && !refreshed.current) {
      refreshed.current = true;
      // Give the database a moment so the refreshed page agrees.
      const t = setTimeout(() => router.refresh(), 1500);
      return () => clearTimeout(t);
    }
  }, [left, router]);

  const urgent = left !== null && left <= 60;
  return (
    <span
      className={cn("inline-flex items-center gap-1 font-semibold tabular-nums", urgent ? "text-error" : "text-pending", className)}
      role="timer"
      aria-live="off"
    >
      {left === null ? "–:––" : left > 0 ? `${countdownLabel(left)} left` : "Time's up"}
    </span>
  );
}
