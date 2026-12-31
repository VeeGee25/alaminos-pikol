import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/** Title block shared by the owner pages: breadcrumb, title, badge, subtitle and actions. */
export function PageHeader({
  title,
  description,
  back,
  badge,
  actions,
  compact = false,
}: {
  title: ReactNode;
  description?: ReactNode;
  back?: { href: string; label: string };
  badge?: ReactNode;
  actions?: ReactNode;
  /** Drops the description on phones, where the work should start higher up. */
  compact?: boolean;
}) {
  return (
    <div className="space-y-2">
      {back && (
        <nav aria-label="Breadcrumb">
          <Link href={back.href} className="inline-flex min-h-11 items-center text-sm font-medium text-primary hover:underline">
            ← {back.label}
          </Link>
        </nav>
      )}
      {/* As tall as a button, so pages with and without one line up. */}
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold">{title}</h1>
          {badge}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-3">{actions}</div>}
      </div>
      {description && (
        <p className={cn("max-w-prose text-pretty text-sm text-muted", compact && "max-sm:hidden")}>{description}</p>
      )}
    </div>
  );
}
