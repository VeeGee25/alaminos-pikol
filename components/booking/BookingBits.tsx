import Link from "next/link";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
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
export function LinkTabs({ items, label }: { items: Array<{ href: string; label: string; active: boolean }>; label: string }) {
  return (
    <nav aria-label={label} className="-mx-1 overflow-x-auto">
      <ul className="flex gap-1 px-1">
        {items.map((t) => (
          <li key={t.href}>
            <Link
              href={t.href}
              aria-current={t.active ? "page" : undefined}
              className={cn(
                "inline-flex min-h-11 items-center whitespace-nowrap rounded-full px-4 text-sm font-semibold",
                t.active ? "bg-text text-surface" : "bg-surface text-muted ring-1 ring-border hover:text-text",
              )}
            >
              {t.label}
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
  auto_accepted: {
    tone: "info",
    text: "The 5-minute window had already ended, so that booking was auto-accepted.",
  },
};

/** Confirmation after an owner decision (the request card itself is gone by then). */
export function DecidedBanner({ value }: { value: string | string[] | undefined }) {
  const info = typeof value === "string" ? DECIDED[value] : undefined;
  return info ? <Alert tone={info.tone}>{info.text}</Alert> : null;
}
