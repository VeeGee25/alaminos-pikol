import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/auth/RoleGate";
import { ClosureForm } from "@/components/owner/ClosureForm";
import { DeleteClosureButton } from "@/components/owner/DeleteClosureButton";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { requireRole } from "@/lib/auth/guards";
import { CANCEL_REASON_LABELS } from "@/lib/bookings/status";
import { getOwnerClosures, getOwnerVenueCourts, type ClosureGroup } from "@/lib/closures/queries";
import { formatManila, manilaDateString } from "@/lib/time";
import { PageHeader } from "@/components/owner/PageHeader";
import { EditorSection } from "@/components/owner/EditorSection";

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
          {g.cancelledCount === 0 ? "No bookings were affected." : `${g.cancelledCount} ${g.cancelledCount === 1 ? "booking" : "bookings"} affected.`}
        </p>
        {removable && <DeleteClosureButton ids={g.ids} />}
      </div>
    </li>
  );
}

async function ClosuresContent({ searchParams }: PageProps<"/owner/closures">) {
  const { userId } = await requireRole("owner", "/owner/closures");
  const { created, cancelled, shortened, removed } = await searchParams;
  const [venues, closures] = await Promise.all([getOwnerVenueCourts(userId), getOwnerClosures(userId)]);
  const withCourts = venues.filter((v) => v.courts.length > 0);
  const today = manilaDateString(new Date());
  const cancelledN = Number(cancelled ?? 0);
  const shortenedN = Number(shortened ?? 0);

  return (
    <div className="space-y-6">
      {typeof created === "string" && (
        <Alert tone="success">
          Courts closed.{" "}
          {cancelledN > 0 &&
            `${cancelledN} ${cancelledN === 1 ? "booking was" : "bookings were"} cancelled, and those players can see why. `}
          {shortenedN > 0 &&
            `${shortenedN} ${shortenedN === 1 ? "game in progress was" : "games in progress were"} ended early and charged only for the hours played.`}
          {cancelledN + shortenedN === 0 && "No bookings needed changing."}
        </Alert>
      )}

      {removed === "1" && <Alert tone="success">Closure removed. Those hours are bookable again.</Alert>}

      <EditorSection
        id="close"
        icon="ban"
        title="Close courts"
        description="For rain, maintenance or a private event. Players can't book closed hours. Bookings in that time are cancelled with your reason; a game in progress is charged for the hours played."
      >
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
      </EditorSection>

      <EditorSection id="upcoming-closures" icon="calendar" title="Current and upcoming">
        {closures.upcoming.length === 0 ? (
          <p className="text-sm text-muted">No closures scheduled.</p>
        ) : (
          <ul className="space-y-3">
            {closures.upcoming.map((g) => (
              <ClosureItem key={g.key} g={g} removable />
            ))}
          </ul>
        )}
      </EditorSection>

      {closures.past.length > 0 && (
        <EditorSection id="past-closures" icon="clock" title="Past 30 days">
          <ul className="space-y-3">
            {closures.past.map((g) => (
              <ClosureItem key={g.key} g={g} removable={false} />
            ))}
          </ul>
        </EditorSection>
      )}
    </div>
  );
}

export default function ClosuresPage(props: PageProps<"/owner/closures">) {
  return (
    <div className="space-y-4">
      <PageHeader title="Closures" description="Close courts and see what's already blocked off." />
      <Suspense fallback={<PageSkeleton />}>
        <ClosuresContent {...props} />
      </Suspense>
    </div>
  );
}
