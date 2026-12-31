"use client";

import { usePathname, useSearchParams } from "next/navigation";

/** Pages with nothing to come back to. */
const NO_RETURN = ["/", "/login", "/signup", "/forgot-password"];

/** `/login` or `/signup`, carrying the current page so the visitor lands back on it. */
export function useReturnHref() {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const here = search ? `${pathname}?${search}` : pathname;
  return (base: "/login" | "/signup") => (NO_RETURN.includes(pathname) ? base : `${base}?next=${encodeURIComponent(here)}`);
}
