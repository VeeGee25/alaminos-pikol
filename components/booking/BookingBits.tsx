import Link from "next/link";
import { Icon, type IconName } from "@/components/layout/Icon";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { LinkPending } from "@/components/ui/LinkPending";
import { cn } from "@/lib/cn";
import { peso } from "@/lib/schedule";
import { formatManila } from "@/lib/time";
import {
  groupBreakdown,
  hoursLabel,
  parseBreakdown,
  statusLabel,
  statusTone,
  type BookingStatus,
} from "@/lib/bookings/status";

export function BookingStatusBadge({ status, audience = "player" }: { status: BookingStatus; audience?: "player" | "owner" }) {
  return <Badge tone={statusTone(status)}>{statusLabel(status, audience)}</Badge>;
}

/** Link tabs (server-rendered; the active one has aria-current). */
export function LinkTabs({
  items,
  label,
  variant = "pill",
}: {
  items: Array<{ href: string; label: string; active: boolean; icon?: IconName; count?: number }>;
  label: string;
  /** "underline" matches the owner dashboard's section tabs. */
  variant?: "pill" | "underline" | "segmented";
}) {
  if (variant === "segmented") {
    return (
      <nav aria-label={label}>
        <ul className="grid rounded-full border border-border bg-surface p-0.5 shadow-sm" style={{ gridTemplateColumns: `repeat(${items.length}, 1fr)` }}>
          {items.map((t) => (
            <li key={t.href}>
              <Link
                href={t.href}
                aria-current={t.active ? "page" : undefined}
                className={cn(
                  "flex min-h-11 items-center justify-center rounded-full px-4 text-base font-semibold",
                  t.active ? "bg-primary text-white shadow" : "text-primary hover:bg-primary-light",
                )}
              >
                {t.label}
                <LinkPending />
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    );
  }

  return (
    <nav aria-label={label} className="-mx-1 overflow-x-auto">
      {/* Underline tabs wrap, so none hides off the side of a phone. */}
      <ul className={cn("flex gap-1 px-1", variant === "underline" && "flex-wrap")}>
        {items.map((t) => (
          <li key={t.href}>
            <Link
              href={t.href}
              aria-current={t.active ? "page" : undefined}
              className={cn(
                "inline-flex min-h-11 items-center gap-2 whitespace-nowrap px-4 text-sm font-semibold",
                variant === "pill"
                  ? cn("rounded-full", t.active ? "bg-text text-surface" : "bg-surface text-muted ring-1 ring-border hover:text-text")
                  : cn(
                      "min-w-11 justify-center rounded-t-xl border-b-2 max-sm:gap-1.5 max-sm:px-2",
                      t.active
                        ? "border-primary bg-primary-light text-primary"
                        : "border-transparent text-muted hover:bg-primary-light hover:text-text",
                    ),
              )}
            >
              {t.icon && <Icon name={t.icon} className={cn("h-5 w-5", variant === "underline" && "max-sm:hidden")} />}
              {t.label}
              <LinkPending />
              {t.count !== undefined && (
                <span className="rounded-full bg-primary-light px-2 py-0.5 text-xs text-primary-dark">{t.count}</span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function PriceBreakdown({ breakdown, total, hours }: { breakdown: unknown; total: number; hours: number }) {
  const groups = groupBreakdown(parseBreakdown(breakdown));
  return (
    <div className="space-y-1 text-sm">
      <ul className="space-y-1">
        {groups.map((g) => (
          <li key={g.from} className="flex justify-between gap-3">
            <span className="text-muted">
              {formatManila(g.from, "h a")}–{formatManila(g.to, "h a")} · {hoursLabel(g.hours)} × {peso(g.rate)}
            </span>
            <span>{peso(g.rate * g.hours)}</span>
          </li>
        ))}
      </ul>
      <p className="flex justify-between border-t border-border pt-2 font-semibold">
        <span>Total ({hoursLabel(hours)})</span>
        <span>{peso(total)}</span>
      </p>
    </div>
  );
}

const DECIDED: Record<string, { tone: "success" | "info"; text: string }> = {
  accepted: { tone: "success", text: "Booking accepted." },
  rejected: { tone: "success", text: "Booking rejected. The player will see your reason." },
  cancelled: { tone: "success", text: "Booking cancelled. The player will see your reason." },
  changed: { tone: "info", text: "That booking changed before your action went through, so nothing was done. Check its status below." },
  ended_early: { tone: "success", text: "Booking ended early. Only the hours played are charged." },
  auto_accepted: {
    tone: "info",
    text: "The 5-minute window had already ended, so that booking was auto-accepted.",
  },
};

/** Confirmation after an owner decision (the request card itself is gone by then). */
export function DecidedBanner({ value, detail }: { value: string | string[] | undefined; detail?: string }) {
  const info = typeof value === "string" ? DECIDED[value] : undefined;
  return info ? (
    <Alert tone={info.tone}>
      {info.text}
      {detail && <span className="block font-semibold">{detail}</span>}
    </Alert>
  ) : null;
}
