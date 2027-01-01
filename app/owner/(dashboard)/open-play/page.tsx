import type { Metadata } from "next";
import Link from "next/link";
import { io } from "next/cache";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/auth/RoleGate";
import { OpenPlayStateBadge, SkillBadge, SpotsMeter } from "@/components/open-play/OpenPlayBits";
import { OwnerHostOpenPlayForm } from "@/components/open-play/OpenPlayForms";
import { Badge } from "@/components/ui/Badge";
import { requireRole } from "@/lib/auth/guards";
import { bookingTimeLabel } from "@/lib/bookings/status";
import { getOwnerVenueCourts } from "@/lib/closures/queries";
import { openPlaySessionState, pricePerPersonLabel, spotsLabel } from "@/lib/open-play/display";
import { getOwnerSessions, getTakenCounts, type OwnerSession } from "@/lib/open-play/queries";
import { VACANCY_DAYS, vacantDays } from "@/lib/open-play/vacancy";
import { getCourtWeeks } from "@/lib/owner/calendar-queries";
import { addDaysToDateString, manilaDateString, startOfManilaWeek } from "@/lib/time";
import { PageHeader } from "@/components/owner/PageHeader";
import { EditorSection } from "@/components/owner/EditorSection";

export const metadata: Metadata = { title: "Open Play" };

function SessionItem({ s, taken, ownerId, now }: { s: OwnerSession; taken: number; ownerId: string; now: Date }) {
  const stored = openPlaySessionState(s.status, s.booking.starts_at, s.booking.ends_at, now);
  const state = s.closed_at && (stored === "open" || stored === "full") ? "closed" : stored;
  return (
    <li className="space-y-3 rounded-card border border-border bg-surface p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-semibold">
            <Link href={`/open-play/${s.id}`} className="inline-flex min-h-11 items-center hover:underline">
              {s.title}
            </Link>
          </p>
          <p className="text-sm text-muted">
            {bookingTimeLabel(s.booking.starts_at, s.booking.ends_at)} · {s.booking.court.venue.name}, {s.booking.court.name}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {s.host_id === ownerId ? <Badge tone="success">Your session</Badge> : <Badge>Player-hosted</Badge>}
          <SkillBadge level={s.skill_level} />
          <OpenPlayStateBadge state={state} />
        </div>
      </div>
      {(state === "open" || state === "full") && (
        <div className="space-y-1 text-sm">
          <SpotsMeter taken={taken} max={s.max_players} />
          <p>
            <span className="font-medium">{spotsLabel(s.max_players - taken, s.max_players)}</span>
            <span className="text-muted"> · {pricePerPersonLabel(s.price_per_person)}</span>
          </p>
        </div>
      )}
      {(state === "closed" || state === "started" || state === "completed") && (
        <p className="text-sm">
          <span className="font-medium">
            {taken} {state === "completed" ? "played" : state === "started" ? "playing" : "going"}
          </span>
          <span className="text-muted"> · {pricePerPersonLabel(s.price_per_person)}</span>
        </p>
      )}
      <div className="flex flex-wrap gap-4 text-sm">
        <Link href={`/open-play/${s.id}`} className="inline-flex min-h-11 items-center font-semibold text-primary hover:underline">
          Players →
        </Link>
        <Link href={`/owner/bookings/${s.booking.id}`} className="inline-flex min-h-11 items-center font-semibold text-primary hover:underline">
          Booking →
        </Link>
      </div>
    </li>
  );
}

async function OpenPlayContent() {
  const { userId } = await requireRole("owner", "/owner/open-play");
  await io();
  const now = new Date();
  const [venues, notEnded, past] = await Promise.all([
    getOwnerVenueCourts(userId),
    getOwnerSessions(userId, "upcoming"),
    getOwnerSessions(userId, "past"),
  ]);
  const upcoming = notEnded.filter((s) => s.status !== "cancelled");
  const over = [...notEnded.filter((s) => s.status === "cancelled"), ...past];
  const counts = await getTakenCounts([...upcoming, ...over.slice(0, 20)].map((s) => s.id));
  const activeCourts = venues.flatMap((v) =>
    v.courts.filter((c) => c.is_active).map((c) => ({ id: c.id, label: venues.length > 1 ? `${v.name} · ${c.name}` : c.name })),
  );
  // Whole weeks covering today and the days after it.
  const today = manilaDateString(now);
  const lastDay = addDaysToDateString(today, VACANCY_DAYS - 1);
  const weekStarts: string[] = [];
  for (let d = startOfManilaWeek(now); d <= lastDay; d = addDaysToDateString(d, 7)) weekStarts.push(d);
  const ids = activeCourts.map((c) => c.id);
  const weeks = await Promise.all(weekStarts.map((w) => getCourtWeeks(ids, w)));
  const courts = activeCourts.map((c) => ({ ...c, days: vacantDays(weeks.flatMap((m) => m.get(c.id) ?? []), today) }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Open Play"
        description="Host group sessions on your courts, and see sessions players open on their bookings."
      />

      <EditorSection id="upcoming" icon="users" title={`Upcoming (${upcoming.length})`}>
        {upcoming.length === 0 ? (
          <p className="text-sm text-muted">No upcoming Open Play on your courts.</p>
        ) : (
          <ul className="space-y-3">
            {upcoming.map((s) => (
              <SessionItem key={s.id} s={s} taken={counts[s.id] ?? 0} ownerId={userId} now={now} />
            ))}
          </ul>
        )}
      </EditorSection>

      <details className="rounded-card border border-border bg-surface p-4" open={upcoming.length === 0}>
        <summary className="inline-flex min-h-11 cursor-pointer items-center text-lg font-semibold text-primary">+ Host a session</summary>
        <div className="pt-3">
        {courts.length === 0 ? (
          <p className="text-sm text-muted">
            You need an active court first.{" "}
            <Link href="/owner/venues" className="inline-flex min-h-11 items-center font-semibold text-primary hover:underline">
              Set up your courts
            </Link>
          </p>
        ) : (
          <OwnerHostOpenPlayForm courts={courts} today={today} />
        )}
        </div>
      </details>

      {over.length > 0 && (
        <details className="space-y-3">
          <summary className="inline-flex min-h-11 cursor-pointer items-center text-lg font-semibold">Past and cancelled ({over.length})</summary>
          <ul className="space-y-3">
            {over.slice(0, 20).map((s) => (
              <SessionItem key={s.id} s={s} taken={counts[s.id] ?? 0} ownerId={userId} now={now} />
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

export default function OwnerOpenPlayPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <OpenPlayContent />
    </Suspense>
  );
}
