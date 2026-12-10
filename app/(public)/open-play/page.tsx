import type { Metadata } from "next";
import Link from "next/link";
import { io } from "next/cache";
import { Suspense } from "react";
import { OpenPlayCard, OpenPlayGridSkeleton } from "@/components/open-play/OpenPlayBits";
import { Button, buttonClasses } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { Select } from "@/components/ui/Select";
import { SKILL_LABELS, SKILL_LEVELS, type SkillLevel } from "@/lib/open-play/display";
import { listOpenPlay } from "@/lib/open-play/queries";
import { manilaDateString } from "@/lib/time";
import { getVenueSummaries, type VenueSummary } from "@/lib/venues/queries";

export const metadata: Metadata = {
  title: "Open Play",
  description: "Join pickleball Open Play sessions in Alaminos City: pick a game with spots left and just show up.",
};

type Props = PageProps<"/open-play">;

interface Filters {
  date: string | null;
  venue: string | null;
  skill: SkillLevel | null;
}

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function one(v: string | string[] | undefined): string {
  return typeof v === "string" ? v : "";
}

function parseFilters(raw: Record<string, string | string[] | undefined>): Filters {
  const date = one(raw.date);
  const venue = one(raw.venue);
  const skill = one(raw.skill);
  return {
    date: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null,
    venue: GUID.test(venue) ? venue : null,
    skill: (SKILL_LEVELS as readonly string[]).includes(skill) ? (skill as SkillLevel) : null,
  };
}

function FilterForm({ f, venues, today }: { f: Filters; venues: VenueSummary[]; today: string }) {
  return (
    <form action="/open-play" method="get" aria-label="Filter sessions" className="grid gap-3 rounded-card border border-border bg-surface p-4 sm:grid-cols-4 sm:items-end">
      <div>
        <Label htmlFor="op-date" className="text-xs">
          Date
        </Label>
        <Input id="op-date" name="date" type="date" min={today} defaultValue={f.date ?? ""} className="text-sm" />
      </div>
      <div>
        <Label htmlFor="op-venue" className="text-xs">
          Venue
        </Label>
        <Select id="op-venue" name="venue" defaultValue={f.venue ?? ""}>
          <option value="">All venues</option>
          {venues.map((v) => (
            <option key={v.id} value={v.id ?? ""}>
              {v.name}
            </option>
          ))}
        </Select>
      </div>
      <div>
        <Label htmlFor="op-skill" className="text-xs">
          Skill level
        </Label>
        <Select id="op-skill" name="skill" defaultValue={f.skill ?? ""}>
          <option value="">Any level</option>
          {SKILL_LEVELS.filter((s) => s !== "all").map((s) => (
            <option key={s} value={s}>
              {SKILL_LABELS[s]}
            </option>
          ))}
        </Select>
      </div>
      <div className="flex gap-2">
        <Button type="submit" className="flex-1">
          Show sessions
        </Button>
        {(f.date || f.venue || f.skill) && (
          <Link href="/open-play" className={buttonClasses({ variant: "ghost" })}>
            Clear
          </Link>
        )}
      </div>
    </form>
  );
}

async function Sessions({ searchParams }: Props) {
  const f = parseFilters(await searchParams);
  await io();
  const today = manilaDateString(new Date());
  const [venues, sessions] = await Promise.all([
    getVenueSummaries(),
    listOpenPlay({ date: f.date, venueId: f.venue, skill: f.skill }),
  ]);
  const mine = sessions.filter((s) => s.is_host || s.is_joined);
  const others = sessions.filter((s) => !s.is_host && !s.is_joined);
  const filtered = !!(f.date || f.venue || f.skill);

  return (
    <div className="space-y-6">
      <FilterForm f={f} venues={venues} today={today} />

      {mine.length > 0 && (
        <section aria-labelledby="mine-heading" className="space-y-3">
          <h2 id="mine-heading" className="text-lg font-semibold">
            Your sessions
          </h2>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {mine.map((s) => (
              <li key={s.id}>
                <OpenPlayCard s={s} headingLevel="h3" />
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="list-heading" className="space-y-3">
        <h2 id="list-heading" className="text-sm text-muted" aria-live="polite">
          <span className="font-semibold text-text">
            {others.length} {others.length === 1 ? "session" : "sessions"} with spots left
          </span>
          {filtered && " · filtered"}
        </h2>
        {others.length === 0 ? (
          <Card className="space-y-2 text-center">
            <p className="font-medium">{filtered ? "No sessions match those filters." : "No Open Play sessions are open right now."}</p>
            <p className="text-sm text-muted">
              Got a booking? Open it to other players from{" "}
              <Link href="/bookings" className="font-semibold text-primary hover:underline">
                My bookings
              </Link>
              .
            </p>
          </Card>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {others.map((s) => (
              <li key={s.id}>
                <OpenPlayCard s={s} headingLevel="h3" />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

export default function OpenPlayPage(props: Props) {
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-3xl font-bold">Open Play</h1>
        <p className="mt-1 text-muted">
          Games with open spots. Join, pay your share to the host, and just show up.
        </p>
      </div>
      <Suspense fallback={<OpenPlayGridSkeleton count={6} />}>
        <Sessions {...props} />
      </Suspense>
    </div>
  );
}
