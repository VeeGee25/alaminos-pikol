import Link from "next/link";
import type { ReactNode } from "react";
import { Card } from "@/components/ui/Card";

export function AuthShell({ title, subtitle, children, footer }: { title: string; subtitle?: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="space-y-4">
      <div className="space-y-1 text-center">
        <h1 className="text-2xl font-bold">{title}</h1>
        {subtitle && <p className="text-sm text-muted">{subtitle}</p>}
      </div>
      <Card className="space-y-5">{children}</Card>
      {footer && <div className="text-center text-sm text-muted">{footer}</div>}
    </div>
  );
}

/**
 * The login/signup switch. Over another page it swaps the form in place, so
 * Close still returns there. On /login or /signup opened directly it is a normal
 * page load, so Close there always goes home.
 */
export function AuthSwitchLink({ href, standalone, children }: { href: string; standalone: boolean; children: ReactNode }) {
  const className = "font-semibold text-primary underline-offset-2 hover:underline";
  return standalone ? (
    <a href={href} className={className}>
      {children}
    </a>
  ) : (
    <Link href={href} replace scroll={false} className={className}>
      {children}
    </Link>
  );
}

export function Divider({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-3 text-xs uppercase tracking-wide text-muted">
      <span className="h-px flex-1 bg-border" />
      {label}
      <span className="h-px flex-1 bg-border" />
    </div>
  );
}

export function FormSkeleton() {
  return <div aria-hidden="true" className="h-64 animate-pulse rounded-card bg-border/50" />;
}
