"use client";

import { useEffect, useState } from "react";

/**
 * Decorative ticking countdown (loops from 4:59). Starts at a fixed value so
 * server and client render the same text.
 */
export function Countdown({ start = 252 }: { start?: number }) {
  const [left, setLeft] = useState(start);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = setInterval(() => setLeft((s) => (s <= 1 ? 299 : s - 1)), 1000);
    return () => clearInterval(id);
  }, []);
  const m = Math.floor(left / 60);
  const s = String(left % 60).padStart(2, "0");
  return (
    <span className="tabular-nums">
      {m}:{s}
    </span>
  );
}
