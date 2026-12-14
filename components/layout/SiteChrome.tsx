"use client";

import { useSelectedLayoutSegment } from "next/navigation";
import { Suspense, type ReactNode } from "react";

function Outside({ children }: { children: ReactNode }) {
  return useSelectedLayoutSegment() === "admin" ? null : children;
}

/** Public-site header, footer and tab bar. The admin area has its own shell, so they're left out there. */
export function SiteChrome({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={children}>
      <Outside>{children}</Outside>
    </Suspense>
  );
}
