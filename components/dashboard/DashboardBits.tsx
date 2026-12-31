import Link from "next/link";
import type { ReactNode } from "react";
import { LinkPending } from "@/components/ui/LinkPending";
import { Icon, type IconName } from "@/components/layout/Icon";
import { cn } from "@/lib/cn";

export function Stat({
  href,
  icon,
  label,
  value,
  note,
  noteClassName = "text-muted",
  attention = false,
  children,
}: {
  href: string;
  icon: IconName;
  label: string;
  value: number;
  note: string;
  noteClassName?: string;
  attention?: boolean;
  children?: ReactNode;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "flex gap-4 rounded-card border p-4 shadow-sm transition-colors hover:border-primary",
        attention ? "border-pending/30 bg-pending-soft/50" : "border-border bg-surface",
      )}
    >
      <span
        className={cn(
          "flex h-12 w-12 shrink-0 items-center justify-center rounded-full",
          attention ? "bg-pending-soft text-pending" : "bg-primary-light/60 text-primary-dark",
        )}
      >
        <Icon name={icon} className="h-6 w-6" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium">{label}</span>
        <span className="block text-3xl font-bold tabular-nums">{value}</span>
        <span className={cn("block text-xs", noteClassName)}>{note}</span>
      </span>
      {children}
    </Link>
  );
}

export function PanelHeader({
  id,
  title,
  icon,
  children,
}: {
  id?: string;
  title: ReactNode;
  icon?: IconName;
  children?: ReactNode;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <h2 id={id} className="flex items-center gap-2 text-lg font-bold">
        {icon && <Icon name={icon} className="h-6 w-6 text-primary" />}
        {title}
      </h2>
      {children}
    </div>
  );
}

export function MoreLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-primary hover:underline">
      {children}
      <Icon name="arrowRight" className="h-4 w-4" />
    </Link>
  );
}

/** This week / last week switch for the booking trend chart. */
export function WeekToggle({ base, last }: { base: string; last: boolean }) {
  return (
    <div className="flex rounded-xl border border-border p-1 text-xs font-semibold">
      {[
        { href: base, label: "This Week", on: !last },
        { href: `${base}?week=last`, label: "Last Week", on: last },
      ].map((r) => (
        <Link
          key={r.href}
          href={r.href}
          scroll={false}
          aria-current={r.on ? "true" : undefined}
          className={cn("inline-flex min-h-11 items-center whitespace-nowrap rounded-lg px-3", r.on ? "bg-primary-light text-primary-dark" : "text-muted")}
        >
          {r.label}
          <LinkPending />
        </Link>
      ))}
    </div>
  );
}

export function QuickActions({ actions }: { actions: Array<{ href: string; label: string; icon: IconName }> }) {
  return (
    <div className="grid grid-cols-3 gap-3">
      {actions.map((a, i) => (
        <Link
          key={a.href}
          href={a.href}
          className={cn(
            "flex min-h-20 flex-col items-center justify-center gap-1 rounded-xl px-2 text-center text-sm font-semibold",
            i === 0
              ? "bg-primary text-on-primary hover:bg-primary-hover"
              : "bg-primary-light/60 text-primary-dark hover:bg-primary-light",
          )}
        >
          <Icon name={a.icon} className="h-6 w-6" />
          {a.label}
        </Link>
      ))}
    </div>
  );
}
