"use client";

import { usePathname } from "next/navigation";
import { LinkButton } from "@/components/ui/Button";
import { useReturnHref } from "@/lib/hooks/useReturnHref";

/** The header's Log in and Sign up, which bring the visitor back to this page. */
export function VisitorLinks() {
  const href = useReturnHref();
  // On the home page "Find a court" leads, and phones have "Log in" in the tab bar.
  const home = usePathname() === "/";
  return (
    <div className="flex shrink-0 items-center gap-1 whitespace-nowrap sm:gap-2">
      <LinkButton href={href("/login")} variant="ghost" className={home ? "max-md:hidden" : "max-sm:px-3"}>
        Log in
      </LinkButton>
      <LinkButton href={href("/signup")} variant={home ? "secondary" : "primary"} className="max-sm:px-4 max-[359px]:px-3">
        Sign up
      </LinkButton>
    </div>
  );
}
