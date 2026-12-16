"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * Fades a section in the first time it scrolls into view. Content stays fully
 * visible without JS, for reduced-motion users, and for anything already on
 * screen at load. Once shown, no transform or opacity is left behind (they would
 * create a stacking context and break the ball layer ordering).
 */
export function Reveal({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"idle" | "hidden" | "shown">("idle");

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) return;
    // Already on screen (or above it, after a reload mid-page): leave it alone.
    if (el.getBoundingClientRect().top < window.innerHeight * 0.9) return;
    setState("hidden");
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setState("shown");
          io.disconnect();
        }
      },
      { rootMargin: "0px 0px -12% 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      className={
        state === "hidden"
          ? "relative z-[2] translate-y-8 opacity-0"
          : state === "shown"
            ? "relative z-[2] animate-[reveal-in_0.7s_ease-out_backwards]"
            : "relative z-[2]"
      }
    >
      {children}
    </div>
  );
}
