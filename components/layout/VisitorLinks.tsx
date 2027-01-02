"use client";

import { usePathname } from "next/navigation";
import { useState } from "react";
import { LinkButton } from "@/components/ui/Button";
import { useReturnHref } from "@/lib/hooks/useReturnHref";

/** Routes that show as a form over another page. */
const FORMS = ["/login", "/signup"];

/** The header's Log in and Sign up, which bring the visitor back to this page. */
export function VisitorLinks() {
  const href = useReturnHref();
  const pathname = usePathname();
  // The page in view, which a form leaves in place. Opened directly, a form sits over the home page.
  const [page, setPage] = useState(FORMS.includes(pathname) ? "/" : pathname);
  if (!FORMS.includes(pathname) && pathname !== page) setPage(pathname);
  // On the home page "Find a court" leads, so Sign up steps back to secondary.
  const home = page === "/";
  return (
    <div className="flex shrink-0 items-center gap-1 whitespace-nowrap sm:gap-2">
      <LinkButton href={href("/login")} variant="ghost" className="max-sm:px-3">
        Log in
      </LinkButton>
      <LinkButton href={href("/signup")} variant={home ? "secondary" : "primary"} className="max-sm:px-4 max-[359px]:px-3">
        Sign up
      </LinkButton>
    </div>
  );
}
