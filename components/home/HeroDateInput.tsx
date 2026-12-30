"use client";

import { manilaDateString } from "@/lib/time";

/**
 * Date input that blocks days before today (Manila). The minimum is set in the
 * browser because the home page is prerendered, where "today" would go stale.
 */
export function HeroDateInput({ className }: { className: string }) {
  return (
    <input
      ref={(el) => {
        if (el) el.min = manilaDateString(new Date());
      }}
      id="search-date"
      name="date"
      type="date"
      required
      className={className}
    />
  );
}
