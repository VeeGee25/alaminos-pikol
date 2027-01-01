import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { io } from "next/cache";
import { Suspense } from "react";
import { OpenPlayCard, OpenPlayGridSkeleton } from "@/components/open-play/OpenPlayBits";
import { LinkButton } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { Select } from "@/components/ui/Select";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { cn } from "@/lib/cn";
import {
  choiceDates,
  DAY_CHOICES,
  SKILL_HINTS,
  SKILL_LABELS,
  SKILL_LEVELS,
  type DayChoice,
  type SkillLevel,
} from "@/lib/open-play/display";
import { listOpenPlay } from "@/lib/open-play/queries";
import { formatManila, manilaDateHourToUtc, manilaDateString } from "@/lib/time";

export const metadata: Metadata = {
  title: "Open Play",
  description: "Join pickleball Open Play sessions in Alaminos City: pick a game with spots left and just show up.",
};

type Props = PageProps<"/open-play">;
type Session = Awaited<ReturnType<typeof listOpenPlay>>[number];

interface Filters {
  date: string | null;
  when: DayChoice | null;
  venue: string | null;
  skill: SkillLevel | null;
}

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function one(v: string | string[] | undefined): string {
  return typeof v === "string" ? v : "";
}

function parseFilters(raw: Record<string, string | string[] | undefined>): Filters {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(one(raw.date)) ? one(raw.date) : null;
  const venue = one(raw.venue);
  const skill = one(raw.skill);
  return {
    date,
    // A picked date wins over a quick choice.
    when: date ? null : (DAY_CHOICES.find((c) => c.id === one(raw.when))?.id ?? null),
    venue: GUID.test(venue) ? venue : null,
    skill: (SKILL_LEVELS as readonly string[]).includes(skill) ? (skill as SkillLevel) : null,
  };
}

function chipHref(f: Filters, when: DayChoice | null): string {
  const query = new URLSearchParams();
  if (when) query.set("when", when);
  if (f.venue) query.set("venue", f.venue);
  if (f.skill) query.set("skill", f.skill);
  const q = query.toString();
  return q ? `/open-play?${q}` : "/open-play";
}

function FilterForm({ f, venues, today }: { f: Filters; venues: [string, string][]; today: string }) {
  return (
    <div className="space-y-3">
      <nav aria-label="Quick date choices" className="flex flex-wrap gap-2">
        {[{ id: null, label: "Any day" }, ...DAY_CHOICES].map((c) => {
          const active = !f.date && f.when === c.id;
          return (
            <Link
              key={c.label}
              href={chipHref(f, c.id)}
              aria-current={active ? "true" : undefined}
              className={cn(
                "inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-semibold",
                active ? "border-primary bg-primary text-on-primary" : "border-border bg-surface hover:bg-primary-light",
              )}
            >
              {c.label}
            </Link>
          );
        })}
      </nav>
      {/* Keyed so the fields follow the address after Clear or a quick choice. */}
      <details key={`${f.date}-${f.venue}-${f.skill}`} open={!!(f.date || f.venue || f.skill)}>
        <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold text-primary">More filters</summary>
        <Form
          action="/open-play"
          aria-label="Filter sessions"
          className="grid grid-cols-2 gap-3 rounded-card border border-border bg-surface p-4 sm:grid-cols-4 sm:items-end"
        >
          {f.when && <input type="hidden" name="when" value={f.when} />}
          <div>
            <Label htmlFor="op-date" className="text-xs">
              Date
            </Label>
            <Input id="op-date" name="date" type="date" min={today} defaultValue={f.date ?? ""} />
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
          <div className="col-span-2 sm:col-span-1">
            <Label htmlFor="op-venue" className="text-xs">
              Venue
            </Label>
            <Select id="op-venue" name="venue" defaultValue={f.venue ?? ""}>
              <option value="">All venues</option>
              {venues.map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </Select>
          </div>
          <div className="col-span-2 flex gap-2 sm:col-span-1">
            <SubmitButton className="flex-1" pendingText="Loading…">
              Show sessions
            </SubmitButton>
            {(f.date || f.venue || f.skill) && (
              <LinkButton href="/open-play" variant="ghost">
                Clear
              </LinkButton>
            )}
          </div>
        </Form>
      </details>
    </div>
  );
}

function SessionGrid({ sessions }: { sessions: Session[] }) {
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {sessions.map((s) => (
        <li key={s.id}>
          <OpenPlayCard s={s} headingLevel="h3" />
        </li>
      ))}
    </ul>
  );
}

const dayHeading = (date: string, today: string) =>
  `${date === today ? "Today, " : ""}${formatManila(manilaDateHourToUtc(date, 12), "EEEE, MMM d")}`;

async function Sessions({ searchParams }: Props) {
  const f = parseFilters(await searchParams);
  await io();
  const today = manilaDateString(new Date());
  const all = await listOpenPlay({}, { limit: 100 }).catch(() => null);
  if (!all) {
    return (
      <Card className="space-y-3 text-center">
        <p className="font-medium">We couldn&apos;t load Open Play sessions.</p>
        <LinkButton external href={chipHref(f, f.when)} className="mx-auto">
          Try again
        </LinkButton>
      </Card>
    );
  }

  const mine = all.filter((s) => s.is_host || s.is_joined);
  const rest = all.filter((s) => !s.is_host && !s.is_joined);
  const dates = f.date ? [f.date] : f.when ? choiceDates(f.when, today) : null;
  const others = rest.filter(
    (s) =>
      (!dates || dates.includes(manilaDateString(new Date(s.starts_at)))) &&
      (!f.venue || s.venue_id === f.venue) &&
      (!f.skill || s.skill_level === f.skill || s.skill_level === "all"),
  );
  // Only venues that have a session to show (plus the one already chosen).
  const venues = [...new Map(all.filter((s) => rest.includes(s) || s.venue_id === f.venue).map((s) => [s.venue_id, s.venue_name]))].sort(
    (a, b) => a[1].localeCompare(b[1]),
  );
  const filtered = !!(f.date || f.when || f.venue || f.skill);
  const days = [...new Set(others.map((s) => manilaDateString(new Date(s.starts_at))))];

  return (
    <div className="space-y-6">
      {(rest.length > 0 || filtered) && <FilterForm f={f} venues={venues} today={today} />}

      <section aria-labelledby="list-heading" className="space-y-4">
        <h2 id="list-heading" className={others.length ? "text-lg font-semibold" : "sr-only"} aria-live="polite">
          {others.length === 0 ? "No sessions to join" : `${others.length} ${others.length === 1 ? "session" : "sessions"} with spots left`}
        </h2>
        {others.length === 0 ? (
          <Card className="space-y-3 text-center">
            <p className="text-balance font-medium">
              {filtered ? "No sessions match those filters." : mine.length ? "No other sessions right now." : "No Open Play sessions are open right now."}
            </p>
            {filtered ? (
              <LinkButton href="/open-play" className="mx-auto">
                Clear filters
              </LinkButton>
            ) : (
              <>
                <p className="text-pretty text-sm text-muted">Start one: book a court, then open it to other players.</p>
                <LinkButton href="/venues" className="mx-auto">
                  Find a court to host
                </LinkButton>
              </>
            )}
            <p>
              <Link href="/open-play/host" className="inline-flex min-h-11 items-center text-sm font-semibold text-primary hover:underline">
                Already have a booking? Host from it
              </Link>
            </p>
          </Card>
        ) : (
          days.map((day) => (
            <div key={day} className="space-y-3">
              <p className="text-sm font-semibold text-muted">{dayHeading(day, today)}</p>
              <SessionGrid sessions={others.filter((s) => manilaDateString(new Date(s.starts_at)) === day)} />
            </div>
          ))
        )}
      </section>

      {mine.length > 0 && (
        <section aria-labelledby="mine-heading" className="space-y-3">
          <h2 id="mine-heading" className="text-lg font-semibold">
            Your sessions
          </h2>
          <SessionGrid sessions={mine} />
        </section>
      )}
    </div>
  );
}

function ListSkeleton() {
  return (
    <div className="space-y-6" aria-hidden="true">
      <div className="h-24 animate-pulse rounded-card bg-border/40" />
      <OpenPlayGridSkeleton count={6} />
    </div>
  );
}

export default function OpenPlayPage(props: Props) {
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Open Play</h1>
          <p className="mt-1 text-pretty text-muted">
            Games with open spots. Join, then pay your share to the host after you play.
          </p>
        </div>
        <LinkButton href="/open-play/host" variant="accent">
          Host a session
        </LinkButton>
      </div>
      <Suspense fallback={<ListSkeleton />}>
        <Sessions {...props} />
      </Suspense>
      <details className="rounded-card border border-border bg-surface px-4">
        <summary className="flex min-h-11 cursor-pointer items-center font-semibold">How Open Play works</summary>
        <div className="space-y-3 pb-4 text-sm">
          <p>
            A host books a court and opens it to others. Join before it starts, then pay the host after you play, in cash or GCash.
            The app doesn&apos;t collect the money. If the host cancels the court booking, everyone who joined is notified.
          </p>
          <dl className="space-y-1">
            {SKILL_LEVELS.map((s) => (
              <div key={s}>
                <dt className="inline font-semibold">{SKILL_LABELS[s]}: </dt>
                <dd className="inline text-muted">{SKILL_HINTS[s]}</dd>
              </div>
            ))}
          </dl>
        </div>
      </details>
    </div>
  );
}
