import type { ReactNode } from "react";
import { requireRole } from "@/lib/auth/guards";

/**
 * Renders children only for users with the role (admins always pass).
 * Reads the session, so render inside <Suspense>. Roles are read fresh from
 * the database on every request.
 */
export async function RoleGate({ role, next, children }: { role: "owner" | "admin"; next: string; children: ReactNode }) {
  await requireRole(role, next);
  return <>{children}</>;
}

export function PageSkeleton() {
  return (
    <div aria-hidden="true" className="space-y-4">
      <div className="h-8 w-48 animate-pulse rounded-lg bg-border" />
      <div className="h-40 animate-pulse rounded-card bg-border/50" />
    </div>
  );
}
