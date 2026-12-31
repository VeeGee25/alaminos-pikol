"use client";

import { useEffect, useRef, useState } from "react";
import { Icon, type IconName } from "@/components/layout/Icon";
import { cn } from "@/lib/cn";

/** Jump links to the sections of the venue editor, following the scroll. */
export function VenueTabs({ tabs }: { tabs: Array<{ id: string; label: string; icon: IconName }> }) {
  const [active, setActive] = useState(tabs[0]?.id);
  const list = useRef<HTMLUListElement>(null);
  const ids = tabs.map((t) => t.id).join(",");

  useEffect(() => {
    const onScroll = () => {
      // The last section whose top has passed under the tabs.
      let current = ids.split(",")[0];
      for (const id of ids.split(",")) {
        const top = document.getElementById(id)?.getBoundingClientRect().top;
        if (top !== undefined && top <= 160) current = id;
      }
      setActive(current);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [ids]);

  // Keep the current tab in view, without moving the page.
  useEffect(() => {
    const row = list.current?.parentElement;
    const link = list.current?.querySelector<HTMLElement>('[aria-current="location"]');
    if (row && link) row.scrollTo({ left: link.offsetLeft - row.clientWidth / 2 + link.offsetWidth / 2, behavior: "smooth" });
  }, [active]);

  return (
    <nav aria-label="Venue sections" className="sticky top-[var(--alert-h,0px)] z-20 -mx-1 overflow-x-auto bg-background py-1">
      <ul ref={list} className="relative flex gap-1 px-1 text-sm">
        {tabs.map((t) => (
          <li key={t.id}>
            <a
              href={`#${t.id}`}
              aria-current={active === t.id ? "location" : undefined}
              className={cn(
                "inline-flex min-h-11 items-center gap-2 whitespace-nowrap rounded-xl border-b-2 px-3 font-medium",
                active === t.id
                  ? "border-primary bg-primary-light text-primary"
                  : "border-transparent text-muted hover:bg-primary-light hover:text-text",
              )}
            >
              <Icon name={t.icon} className="h-4 w-4" />
              {t.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
