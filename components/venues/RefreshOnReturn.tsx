"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

/**
 * With cache components, a page the user navigates away from is kept alive
 * (hidden) and comes back as they left it: the search, its results and the
 * picked time. Availability may have moved on meanwhile, so reload it.
 */
export function RefreshOnReturn() {
  const router = useRouter();
  const hiddenAt = useRef(0);

  // No pathname dependency: the login dialog changes the URL without hiding this page.
  useEffect(() => {
    // React dev (Strict Mode) runs cleanup + effect back to back on mount.
    if (hiddenAt.current !== 0 && Date.now() - hiddenAt.current > 500) router.refresh();
    return () => {
      hiddenAt.current = Date.now();
    };
  }, [router]);

  return null;
}
