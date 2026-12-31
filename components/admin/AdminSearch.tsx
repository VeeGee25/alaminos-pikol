"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { Icon } from "@/components/layout/Icon";

/** Top-bar user search. Ctrl+K / ⌘K focuses it. */
export function AdminSearch() {
  const ref = useRef<HTMLInputElement>(null);
  const pathname = usePathname();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        ref.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  // The Users page has its own search.
  if (pathname === "/admin/users") return null;

  return (
    <form role="search" method="get" action="/admin/users" className="relative w-full max-w-md">
      <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" />
      <input
        ref={ref}
        name="q"
        type="search"
        aria-label="Search users"
        placeholder="Search users"
        className="min-h-11 w-full rounded-xl border border-border bg-surface pl-10 pr-16 text-sm placeholder:text-muted"
      />
      <kbd className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 rounded-md bg-background px-2 py-0.5 text-xs text-muted sm:block">
        Ctrl K
      </kbd>
    </form>
  );
}
