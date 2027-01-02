"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { isActivePath } from "@/components/layout/ActiveLink";
import { Icon } from "@/components/layout/Icon";
import { cn } from "@/lib/cn";
import { usePendingCount } from "@/lib/owner/pending-count";
import type { NavItem } from "./DashboardNav";

const tab = "flex min-h-14 w-full flex-col items-center justify-center gap-0.5 text-xs font-medium";

/** Phone navigation for the dashboards: the four daily pages, and the rest under More. */
export function OwnerTabBar({
  label,
  main,
  more,
  moreBadge,
}: {
  label: string;
  main: NavItem[];
  more: NavItem[];
  /** Shown on More, so something waiting inside it isn't hidden. */
  moreBadge?: ReactNode;
}) {
  const pathname = usePathname();
  const pending = usePendingCount();
  const [openOn, setOpenOn] = useState<string | null>(null);
  // Navigating closes the menu.
  const open = openOn === pathname;
  const moreActive = more.some((i) => isActivePath(pathname, i.href, i.also, i.exact));

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpenOn(null);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <nav aria-label={label} className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden">
      {open && (
        <>
          <button type="button" aria-label="Close menu" tabIndex={-1} onClick={() => setOpenOn(null)} className="fixed inset-0 -z-10 bg-text/30" />
          <ul id="dashboard-more" className="absolute inset-x-2 bottom-full mb-2 grid grid-cols-2 gap-1 rounded-card border border-border bg-surface p-2 shadow-lg">
            {more.map((item) => {
              const active = isActivePath(pathname, item.href, item.also, item.exact);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    onClick={() => setOpenOn(null)}
                    className={cn("flex min-h-12 items-center gap-3 rounded-xl px-3 text-sm font-medium", active ? "bg-primary text-on-primary" : "hover:bg-primary-light")}
                  >
                    <Icon name={item.icon} />
                    {item.label}
                    {item.badge && <span className="ml-auto">{item.badge}</span>}
                  </Link>
                </li>
              );
            })}
          </ul>
        </>
      )}
      <ul className="grid grid-cols-5">
        {main.map((item) => {
          const active = isActivePath(pathname, item.href, item.also, item.exact);
          const badge = item.href === "/owner/bookings" && pending > 0 ? pending : 0;
          return (
            <li key={item.href}>
              <Link href={item.href} aria-current={active ? "page" : undefined} className={cn(tab, active ? "text-primary" : "text-muted")}>
                <span className={cn("relative flex h-7 w-12 items-center justify-center rounded-full", active && "bg-primary-light")}>
                  <Icon name={item.icon} />
                  {item.badge && <span className="absolute -top-1 right-0">{item.badge}</span>}
                  {badge > 0 && (
                    <span aria-hidden="true" className="absolute -top-1 right-0 min-w-5 rounded-full bg-error px-1 text-center text-xs font-bold leading-5 text-on-primary">
                      {badge}
                    </span>
                  )}
                </span>
                {item.label}
                {badge > 0 && <span className="sr-only">, {badge} waiting</span>}
              </Link>
            </li>
          );
        })}
        <li>
          <button
            type="button"
            aria-expanded={open}
            aria-controls="dashboard-more"
            onClick={() => setOpenOn(open ? null : pathname)}
            className={cn(tab, moreActive || open ? "text-primary" : "text-muted")}
          >
            <span className={cn("relative flex h-7 w-12 items-center justify-center rounded-full", moreActive && "bg-primary-light")}>
              <Icon name="dotsHorizontal" />
              {moreBadge && <span className="absolute -top-1 right-0">{moreBadge}</span>}
            </span>
            More
          </button>
        </li>
      </ul>
    </nav>
  );
}
