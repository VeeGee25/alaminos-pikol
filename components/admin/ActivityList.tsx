import Link from "next/link";
import { Icon, type IconName } from "@/components/layout/Icon";
import { Badge } from "@/components/ui/Badge";
import type { Activity } from "@/lib/admin/activity";
import { effectiveStatus, statusLabel, statusTone } from "@/lib/bookings/status";
import { formatManila, manilaDateString } from "@/lib/time";

const ACTIVITY_ICON: Record<Activity["kind"], IconName> = { booking: "calendar", user: "user", review: "star" };

function when(at: string): string {
  const now = new Date();
  if (manilaDateString(now) === manilaDateString(at)) return `Today, ${formatManila(at, "h:mm a")}`;
  const sameYear = manilaDateString(now).slice(0, 4) === manilaDateString(at).slice(0, 4);
  return formatManila(at, sameYear ? "MMM d, h:mm a" : "MMM d, yyyy");
}

export function ActivityList({ items }: { items: Activity[] }) {
  if (items.length === 0) return <p className="text-sm text-muted">Nothing has happened yet.</p>;
  return (
    <ul className="divide-y divide-border">
      {items.map((a) => {
        const status = a.status && effectiveStatus(a.status.status, a.status.respondBy);
        return (
          <li key={`${a.kind}-${a.id}`} className="py-1 first:pt-0 last:pb-0">
            <Link href={a.href} className="flex min-h-11 items-center gap-3 rounded-xl py-2 hover:bg-primary-light/50">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary-light/60 text-primary">
                <Icon name={ACTIVITY_ICON[a.kind]} />
              </span>
              <span className="flex min-w-0 flex-1 flex-col items-start gap-1 sm:flex-row sm:items-center sm:gap-3">
                <span className="w-full min-w-0 flex-1">
                  <span className="block break-words text-sm font-semibold">{a.title}</span>
                  <span className="block break-words text-xs text-muted">
                    {a.detail} · {when(a.at)}
                  </span>
                </span>
                {status && <Badge tone={statusTone(status)}>{statusLabel(status, "admin")}</Badge>}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
