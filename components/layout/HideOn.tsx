"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/** Leaves its children out on one page. */
export function HideOn({ path, children }: { path: string; children: ReactNode }) {
  return usePathname() === path ? null : <>{children}</>;
}
