import Link from "next/link";
import { Badge } from "@/components/ui/Badge";
import { bookingTimeLabel } from "@/lib/bookings/status";
import { cn } from "@/lib/cn";
import {
  openPlayStateLabel,
  openPlayStateTone,
  pricePerPersonLabel,
  SKILL_LABELS,
  spotsLabel,
  type OpenPlayState,
  type SkillLevel,
} from "@/lib/open-play/display";

export function SkillBadge({ level }: { level: SkillLevel }) {
  return <Badge tone="neutral">{SKILL_LABELS[level]}</Badge>;
}

export function OpenPlayStateBadge({ state }: { state: OpenPlayState }) {
  return <Badge tone={openPlayStateTone(state)}>{openPlayStateLabel(state)}</Badge>;
}

/** Bar of spots taken. Decoration only: always show the count in words beside it. */
export function SpotsMeter({ taken, max, className }: { taken: number; max: number; className?: string }) {
  const pct = max > 0 ? Math.min(100, (taken / max) * 100) : 0;
  return (
    <div
      className={cn("h-2 overflow-hidden rounded-full bg-primary-light", className)}
      aria-hidden="true"
    >
      <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
    </div>
  );
}

export interface OpenPlayCardData {
  id: string;
  title: string;
  skill_level: SkillLevel;
  price_per_person: number;
  max_players: number;
  taken: number;
  spots_left: number;
  starts_at: string;
  ends_at: string;
  court_name: string;
  venue_name: string;
  barangay: string;
  host_first_name: string;
  hosted_by_venue: boolean;
  status?: string;
  is_host: boolean;
  is_joined: boolean;
}

/** One session in a list: links to its page. */
export function OpenPlayCard({ s, headingLevel = "h2" }: { s: OpenPlayCardData; headingLevel?: "h2" | "h3" }) {
  const Heading = headingLevel;
  return (
    <article className="relative flex h-full flex-col rounded-card border border-border bg-surface p-5 shadow-sm transition-shadow focus-within:ring-2 focus-within:ring-primary hover:shadow-md">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-lg font-bold">{bookingTimeLabel(s.starts_at, s.ends_at)}</p>
        <SkillBadge level={s.skill_level} />
      </div>
      <Heading className="mt-2 font-semibold">
        <Link href={`/open-play/${s.id}`} className="after:absolute after:inset-0 focus:outline-none">
          {s.title}
        </Link>
      </Heading>
      <p className="mt-1 text-sm text-muted">
        {s.venue_name} · {s.court_name} · {s.barangay}
      </p>
      <p className="mt-1 text-sm text-muted">
        {s.hosted_by_venue ? "Hosted by the venue" : `Hosted by ${s.host_first_name}`}
      </p>
      <div className="mt-auto pt-4">
        {/* A closed session has no spots to fill. */}
        <SpotsMeter taken={s.taken} max={s.max_players} className={s.status === "closed" ? "invisible" : undefined} />
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm">
          <p>
            <span className="font-semibold">
              {s.status === "closed" ? `${s.taken} going` : spotsLabel(s.spots_left, s.max_players)}
            </span>{" "}
            <span className="text-muted">· {pricePerPersonLabel(s.price_per_person)}</span>
          </p>
          {s.is_host ? (
            <Badge tone="success">You&apos;re hosting</Badge>
          ) : s.is_joined ? (
            <Badge tone="success">✓ Joined</Badge>
          ) : s.status === "closed" ? (
            <Badge tone="warning">Closed</Badge>
          ) : null}
        </div>
      </div>
    </article>
  );
}

export function OpenPlayGridSkeleton({ count = 4 }: { count?: number }) {
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <li key={i} className="h-52 animate-pulse rounded-card bg-border/40" />
      ))}
    </ul>
  );
}
