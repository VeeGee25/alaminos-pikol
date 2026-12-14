"use client";

import { useState } from "react";
import { Icon, type IconName } from "@/components/layout/Icon";
import { cn } from "@/lib/cn";

/** Jump links to the sections of the venue editor. */
export function VenueTabs({ tabs }: { tabs: Array<{ id: string; label: string; icon: IconName }> }) {
  const [active, setActive] = useState(tabs[0]?.id);
  return (
    <nav aria-label="Venue sections" className="-mx-1 overflow-x-auto">
      <ul className="flex gap-1 px-1 pb-1 text-sm">
        {tabs.map((t) => (
          <li key={t.id}>
            <a
              href={`#${t.id}`}
              aria-current={active === t.id ? "location" : undefined}
              onClick={() => setActive(t.id)}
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
