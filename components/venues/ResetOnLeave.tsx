"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * With cache components, a page the user navigates away from is kept alive
 * (hidden) and comes back with its client state and URL intact. Effects are
 * cleaned up when the page is hidden, which is exactly "the user left":
 *  - children remount, so picked times and edited form fields start fresh;
 *  - on return to the very same search, the query is dropped so the results
 *    reset too. A new search (different query) is left alone.
 */
export function ResetOnLeave({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [generation, setGeneration] = useState(0);
  const shownWith = useRef<string | null>(null);
  const hiddenAt = useRef(0);

  useEffect(() => {
    const now = window.location.search;
    // React dev (Strict Mode) runs cleanup + effect back to back on mount; only a
    // real absence (the page was hidden for a while) counts as leaving.
    const away = hiddenAt.current !== 0 && Date.now() - hiddenAt.current > 500;
    if (away && shownWith.current === now && now !== "") {
      router.replace(pathname);
    }
    shownWith.current = now;
    return () => {
      hiddenAt.current = Date.now();
      setGeneration((g) => g + 1);
    };
  }, [router, pathname]);

  return <div key={generation}>{children}</div>;
}
