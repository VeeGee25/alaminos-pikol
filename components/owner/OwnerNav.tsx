"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";

const ITEMS = [
  { href: "/owner", label: "Overview", match: (p: string) => p === "/owner" },
  { href: "/owner/venues", label: "Venues & courts", match: (p: string) => p.startsWith("/owner/venues") || p.startsWith("/owner/courts") },
];

export function OwnerNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Owner" className="-mx-1 mb-6 overflow-x-auto">
      <ul className="flex gap-1 px-1">
        {ITEMS.map((item) => {
          const active = item.match(pathname);
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-flex min-h-11 items-center whitespace-nowrap rounded-full px-4 text-sm font-semibold transition-colors",
                  active ? "bg-primary text-on-primary" : "bg-surface text-muted ring-1 ring-border hover:text-text",
                )}
              >
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
