import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/auth/RoleGate";
import { ClosureForm } from "@/components/owner/ClosureForm";
import { DeleteClosureButton } from "@/components/owner/DeleteClosureButton";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { requireRole } from "@/lib/auth/guards";
import { CANCEL_REASON_LABELS } from "@/lib/bookings/status";
import { getOwnerClosures, getOwnerVenueCourts, type ClosureGroup } from "@/lib/closures/queries";
import { formatManila, manilaDateString } from "@/lib/time";

export const metadata: Metadata = { title: "Closures" };

/** "Sat, Dec 19 · all day", "Sat, Dec 19, 2 PM – 6 PM", "Dec 19 – Dec 21 (all day)". */
function whenLabel(startsAt: string, endsAt: string): string {
  const startHour = formatManila(startsAt, "H");
  const endHour = formatManila(endsAt, "H");
  const lastDay = new Date(new Date(endsAt).getTime() - 1);
  if (startHour === "0" && endHour === "0") {
    const a = formatManila(startsAt, "EEE, MMM d");
    const b = formatManila(lastDay, "EEE, MMM d");
    return a === b ? `${a} · all day` : `${a} – ${b} · all day`;
  }
  const sameDay = manilaDateString(startsAt) === manilaDateString(lastDay);
  return sameDay
    ? `${formatManila(startsAt, "EEE, MMM d, h a")} – ${formatManila(endsAt, "h a")}`
    : `${formatManila(startsAt, "EEE, MMM d, h a")} – ${formatManila(endsAt, "EEE, MMM d, h a")}`;
}

function ClosureItem({ g, removable }: { g: ClosureGroup; removable: boolean }) {
  return (
    <li className="space-y-2 rounded-card border border-border bg-surface p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-semibold">{whenLabel(g.startsAt, g.endsAt)}</p>
          <p className="text-sm text-muted">
            {g.venueName} · {g.allCourts ? "All courts" : g.courtNames.join(", ")}
          </p>
        </div>
        <Badge>{CANCEL_REASON_LABELS[g.reason]}</Badge>
      </div>
      {g.note && <p className="text-sm">{g.note}</p>}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted">
          {g.cancelledCount === 0 ? "No bookings were cancelled." : `${g.cancelledCount} ${g.cancelledCount === 1 ? "booking" : "bookings"} cancelled.`}
        </p>
        {removable && <DeleteClosureButton ids={g.ids} />}
      </div>
    </li>
  );
}

async function ClosuresContent({ searchParams }: PageProps<"/owner/closures">) {
  const { userId } = await requireRole("owner", "/owner/closures");
  const { created, cancelled, removed } = await searchParams;
  const [venues, closures] = await Promise.all([getOwnerVenueCourts(userId), getOwnerClosures(userId)]);
  const withCourts = venues.filter((v) => v.courts.length > 0);
  const today = manilaDateString(new Date());
  const cancelledN = Number(cancelled ?? 0);

  return (
    <div className="space-y-6">
      {typeof created === "string" && (
        <Alert tone="success">
          Courts closed.{" "}
          {cancelledN > 0
            ? `${cancelledN} ${cancelledN === 1 ? "booking was" : "bookings were"} cancelled, and those players can see why.`
            : "No bookings needed cancelling."}
        </Alert>
      )}

      {removed === "1" && <Alert tone="success">Closure removed. Those hours are bookable again.</Alert>}

      <Card className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold">Close courts</h2>
          <p className="text-sm text-muted">
            For rain, maintenance or a private event. Players can&apos;t book closed hours, and bookings already in that
            time are cancelled with your reason.
          </p>
        </div>
        {withCourts.length === 0 ? (
          <p className="text-sm text-muted">
            Add a court first.{" "}
            <Link href="/owner/venues" className="font-medium text-primary hover:underline">
              Go to your venues
            </Link>
          </p>
        ) : (
          <ClosureForm venues={withCourts} today={today} />
        )}
      </Card>

      <section aria-labelledby="upcoming-closures" className="space-y-3">
        <h2 id="upcoming-closures" className="text-lg font-semibold">
          Current and upcoming
        </h2>
        {closures.upcoming.length === 0 ? (
          <Card className="p-4 text-sm text-muted">No closures scheduled.</Card>
        ) : (
          <ul className="space-y-3">
            {closures.upcoming.map((g) => (
              <ClosureItem key={g.key} g={g} removable />
            ))}
          </ul>
        )}
      </section>

      {closures.past.length > 0 && (
        <section aria-labelledby="past-closures" className="space-y-3">
          <h2 id="past-closures" className="text-lg font-semibold">
            Past 30 days
          </h2>
          <ul className="space-y-3">
            {closures.past.map((g) => (
              <ClosureItem key={g.key} g={g} removable={false} />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

export default function ClosuresPage(props: PageProps<"/owner/closures">) {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Closures</h1>
      <Suspense fallback={<PageSkeleton />}>
        <ClosuresContent {...props} />
      </Suspense>
    </div>
  );
}
