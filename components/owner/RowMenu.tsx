"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { Icon, type IconName } from "@/components/layout/Icon";
import { cn } from "@/lib/cn";

/**
 * The "⋮" menu on a table row or card. Closes on Escape, on an outside click and,
 * unless `stayOpen`, after a choice.
 */
export function RowMenu({
  label,
  children,
  icon = "dots",
  summaryClassName,
  stayOpen = false,
}: {
  label: string;
  children: ReactNode;
  icon?: IconName;
  summaryClassName?: string;
  stayOpen?: boolean;
}) {
  const ref = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    function close(e: Event) {
      const menu = ref.current;
      if (!menu?.open) return;
      if (e instanceof KeyboardEvent) {
        if (e.key !== "Escape") return;
        menu.querySelector("summary")?.focus();
      } else if ((stayOpen ? menu : menu.querySelector("summary"))?.contains(e.target as Node)) return;
      menu.open = false;
    }
    document.addEventListener("click", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("click", close);
      document.removeEventListener("keydown", close);
    };
  }, [stayOpen]);

  return (
    <details ref={ref} className="relative">
      <summary
        aria-label={label}
        className={cn(
          "flex h-11 w-11 cursor-pointer list-none items-center justify-center rounded-xl hover:bg-primary-light [&::-webkit-details-marker]:hidden",
          summaryClassName,
        )}
      >
        <Icon name={icon} className={cn("h-5 w-5", icon === "dotsHorizontal" && "[stroke-width:3]")} />
      </summary>
      <div className="absolute right-0 top-full z-20 w-56 rounded-xl border border-border bg-surface p-1 text-sm shadow-lg">
        {children}
      </div>
    </details>
  );
}
