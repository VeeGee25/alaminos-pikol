import { Icon, type IconName } from "@/components/layout/Icon";
import { Badge } from "@/components/ui/Badge";
import type { Activity } from "@/lib/admin/activity";
import { effectiveStatus, statusLabel, statusTone } from "@/lib/bookings/status";
import { formatManila, manilaDateString } from "@/lib/time";

const ACTIVITY_ICON: Record<Activity["kind"], IconName> = { booking: "calendar", user: "user", review: "star" };

function when(at: string): string {
  const today = manilaDateString(new Date()) === manilaDateString(at);
  return today ? `Today, ${formatManila(at, "h:mm a")}` : formatManila(at, "MMM d, h:mm a");
}

export function ActivityList({ items }: { items: Activity[] }) {
  if (items.length === 0) return <p className="text-sm text-muted">Nothing has happened yet.</p>;
  return (
    <ul className="divide-y divide-border">
      {items.map((a) => {
        const status = a.status && effectiveStatus(a.status.status, a.status.respondBy);
        return (
          <li key={`${a.kind}-${a.id}`} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary-light/60 text-primary">
              <Icon name={ACTIVITY_ICON[a.kind]} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{a.title}</p>
              <p className="truncate text-xs text-muted">
                {a.detail} · {when(a.at)}
              </p>
            </div>
            {status && <Badge tone={statusTone(status)}>{statusLabel(status, "owner")}</Badge>}
          </li>
        );
      })}
    </ul>
  );
}
