"use client";

import { useSelectedLayoutSegments } from "next/navigation";
import { Suspense, type ReactNode } from "react";

function Outside({ children }: { children: ReactNode }) {
  const [area, group] = useSelectedLayoutSegments();
  return area === "admin" || (area === "owner" && group === "(dashboard)") ? null : children;
}

/**
 * Public-site header, footer and tab bar, left out of the admin and owner
 * dashboards. On pages with a URL parameter the path isn't known while
 * prerendering, so the fallback is hidden by CSS when a dashboard is showing.
 */
export function SiteChrome({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<div className="site-chrome contents">{children}</div>}>
      <Outside>{children}</Outside>
    </Suspense>
  );
}
