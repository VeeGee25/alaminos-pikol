import type { Metadata } from "next";
import Link from "next/link";
import { io } from "next/cache";
import { Suspense } from "react";
import { Icon } from "@/components/layout/Icon";
import { CourtSlotPicker } from "@/components/venues/CourtSlotPicker";
import { DurationSelect } from "@/components/venues/DurationSelect";
import { TimeSelect } from "@/components/venues/TimeSelect";
import { ResetOnLeave } from "@/components/venues/ResetOnLeave";
import { RatingSummary } from "@/components/reviews/ReviewBits";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { hoursLabel } from "@/lib/bookings/status";
import { hour12, peso } from "@/lib/schedule";
import {
  groupByVenue,
  MAX_SEARCH_HOURS,
  parseSearchParams,
  type SearchParams,
} from "@/lib/search";
import { venuePhotoUrl } from "@/lib/storage";
import {
  formatManila,
  manilaDateHourToUtc,
  manilaDateString,
  manilaHour,
} from "@/lib/time";
import { searchCourtDays, type CourtDay } from "@/lib/venues/queries";

export const metadata: Metadata = {
  title: "Find a court",
  description:
    "Pickleball courts in Alaminos City that are free when you want to play, with the total price.",
};

type Props = PageProps<"/search">;

function SearchForm({
  p,
  today,
  hasDate,
}: {
  p: SearchParams;
  today: string;
  hasDate: boolean;
}) {
  return (
    <form
      action="/search"
      method="get"
      aria-label="Search courts"
      className="flex flex-col gap-3 rounded-card border border-border bg-surface p-4 sm:flex-row sm:items-end md:p-5"
    >
      <div className="grid flex-1 gap-3 sm:grid-cols-3">
        <div>
          <Label htmlFor="s-date" className="text-xs">
            Date
          </Label>
          <Input
            id="s-date"
            name="date"
            type="date"
            min={today}
            defaultValue={hasDate ? p.date : undefined}
            required
            className="text-sm"
          />
        </div>
        <div>
          <Label htmlFor="s-start" className="text-xs">
            Start time (preselected)
          </Label>
          <TimeSelect id="s-start" name="start" defaultValue={p.start} />
        </div>
        <div>
          <Label htmlFor="s-hours" className="text-xs">
            How long
          </Label>
          <DurationSelect
            id="s-hours"
            name="hours"
            defaultValue={p.hours}
            options={Array.from({ length: MAX_SEARCH_HOURS }, (_, i) => ({ value: i + 1, label: hoursLabel(i + 1) }))}
          />
        </div>
      </div>

      <Button type="submit" className="w-full shrink-0 sm:w-auto">
        <Icon name="search" className="h-4 w-4" />
        Find a court
      </Button>
    </form>
  );
}

/** Whether every hour of the searched time is free on this court, past midnight too. */
function windowFree(r: CourtDay, p: SearchParams): boolean {
  const window = [...r.cells, ...r.overnight].slice(p.start, p.start + p.hours);
  return (
    r.cells.length === 24 &&
    window.length === p.hours &&
    window.every((c) => c.state === "available")
  );
}

/** One venue with each of its courts and every free hour that day, ready to pick. */
function VenueResultCard({
  courts,
  p,
}: {
  courts: CourtDay[];
  p: SearchParams;
}) {
  const v = courts[0];
  const cheapest = Math.min(...courts.map((c) => c.total));
  return (
    <article
      aria-labelledby={`venue-${v.venue_id}`}
      className="overflow-hidden rounded-card border border-border bg-surface"
    >
      <Link
        href={`/venues/${v.venue_slug}`}
        className="flex items-center gap-4 border-b border-border p-4 hover:bg-primary-light/30 md:gap-6 md:p-5"
      >
        <div className="relative h-20 w-28 shrink-0 overflow-hidden rounded-xl bg-primary-light sm:h-24 sm:w-40">
          {v.cover_path ? (
            // eslint-disable-next-line @next/next/no-img-element -- static or storage-hosted venue photo
            <img
              src={venuePhotoUrl(v.cover_path)}
              alt=""
              loading="lazy"
              decoding="async"
              className="absolute inset-0 h-full w-full object-cover"
            />
          ) : (
            <div className="absolute inset-0 flex items-center justify-center text-primary">
              <Icon name="store" className="h-8 w-8" />
            </div>
          )}
        </div>
        <div className="min-w-0 flex-1 space-y-1.5">
          <h3
            id={`venue-${v.venue_id}`}
            className="text-xl font-extrabold md:text-2xl"
          >
            {v.venue_name}
          </h3>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-sm text-muted">
            <span className="inline-flex items-center gap-1.5">
              <Icon name="pin" className="h-4 w-4 text-primary" />
              {v.barangay}, Alaminos City
            </span>
            <RatingSummary avg={v.avg_rating} count={v.review_count} compact />
          </p>
          <p className="flex items-center gap-1.5 text-sm">
            <Icon name="calendar" className="h-4 w-4 text-primary" />
            <span className="font-semibold">
              {courts.length} {courts.length === 1 ? "court" : "courts"} with
              free times
            </span>
            <span className="text-muted">· from {peso(cheapest)}/hr</span>
          </p>
        </div>
        <Icon
          name="chevronRight"
          className="h-6 w-6 shrink-0"
          label={`View ${v.venue_name}`}
        />
      </Link>
      <ul className="divide-y divide-border">
        {courts.map((r) => {
          // Preselect the searched time when every hour of it is still free.
          const ok = windowFree(r, p);
          return (
            <li key={r.court_id} className="space-y-4 p-4 md:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="flex items-center gap-2 text-lg font-bold">
                  <Icon name="court" className="h-6 w-6 text-primary" />
                  {r.court_name}
                </p>
                <div className="flex flex-wrap gap-2">
                  <Badge className="gap-1.5 bg-primary-light px-3 py-1.5 text-sm text-text">
                    <Icon
                      name={r.is_indoor ? "home" : "sparkle"}
                      className="h-4 w-4"
                    />
                    {r.is_indoor ? "Indoor" : "Outdoor"}
                  </Badge>
                  {r.has_lights && (
                    <Badge className="gap-1.5 bg-primary-light px-3 py-1.5 text-sm text-text">
                      <Icon name="bulb" className="h-4 w-4" />
                      Lights
                    </Badge>
                  )}
                  {r.surface && (
                    <Badge className="gap-1.5 bg-primary-light px-3 py-1.5 text-sm text-text">
                      <Icon name="layers" className="h-4 w-4" />
                      {r.surface}
                    </Badge>
                  )}
                </div>
              </div>
              <CourtSlotPicker
                key={`${r.court_id}-${p.date}-${p.start}-${p.hours}`}
                cells={[...r.cells, ...r.overnight]}
                href={`/venues/${r.venue_slug}/courts/${r.court_id}`}
                courtName={r.court_name}
                venueName={r.venue_name}
                initial={ok ? { start: p.start, count: p.hours } : null}
              />
            </li>
          );
        })}
      </ul>
    </article>
  );
}

async function SearchContent({ searchParams }: Props) {
  const raw = await searchParams;
  // Defaults depend on the current time: render at request time.
  await io();
  const now = new Date();
  const p = parseSearchParams(raw, now);
  // Nothing is searched until the user picks a date (or follows a venue link).
  const hasDate = /^\d{4}-\d{2}-\d{2}$/.test(
    String(Array.isArray(raw.date) ? raw.date[0] : (raw.date ?? "")),
  );
  const searched = hasDate || p.venue !== null;
  const today = manilaDateString(now);
  const startsAt = manilaDateHourToUtc(p.date, p.start);
  const past = searched && p.date < today;
  // The searched hour has already started today.
  const gone = p.date === today && p.start <= manilaHour(now);
  const results = past || !searched ? [] : await searchCourtDays(p);
  const groups = groupByVenue(results);

  return (
    <div className="space-y-5">
      <SearchForm p={p} today={today} hasDate={hasDate} />

      {!searched ? (
        <Card className="text-center">
          <p className="font-medium">
            Pick a date to see which courts are free.
          </p>
        </Card>
      ) : past ? (
        <Alert tone="warning">
          That date has already passed. Pick today or later.
        </Alert>
      ) : (
        <section aria-labelledby="results-heading" className="space-y-3">
          <h2
            id="results-heading"
            className="flex flex-wrap items-center gap-2 text-sm text-muted"
            aria-live="polite"
          >
            <span className="rounded-full bg-primary-light px-3 py-1.5 font-bold text-primary">
              {results.length} {results.length === 1 ? "court" : "courts"} with
              free times
              {groups.length > 0 &&
                ` at ${groups.length} ${groups.length === 1 ? "venue" : "venues"}`}
            </span>
            <span>· {formatManila(startsAt, "EEE, MMM d")}</span>
          </h2>
          {results.length > 0 && !results.some((r) => windowFree(r, p)) && (
            <Alert tone="warning">
              {gone ? (
                <>{hour12(p.start)} today has already passed.</>
              ) : (
                <>
                  No court is free at {hour12(p.start)} for {hoursLabel(p.hours)}{" "}
                  on {formatManila(startsAt, "EEE, MMM d")}.
                </>
              )}{" "}
              Here are the other times that are free that day.
            </Alert>
          )}
          {results.length === 0 ? (
            <Card className="space-y-2 text-center">
              <p className="font-medium">
                {gone
                  ? "No courts have any free times left today."
                  : `No courts have free times on that day, so none are free at ${hour12(p.start)} either.`}
              </p>
              <p className="text-sm text-muted">
                Try a different date or remove some filters.
              </p>
              <Link
                href="/venues"
                className="text-sm font-semibold text-primary hover:underline"
              >
                Browse all venues
              </Link>
        <Link href="/map" className="ml-5 inline-flex min-h-11 items-center text-sm font-semibold text-primary underline underline-offset-2 md:hidden">
          View the map
        </Link>
            </Card>
          ) : (
            <ul className="grid items-start gap-4">
              {groups.map((g) => (
                <li key={g.venueId}>
                  <VenueResultCard courts={g.courts} p={p} />
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}

export default function SearchPage(props: Props) {
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-3xl font-bold">Find a court</h1>
        <p className="mt-1 text-muted">
          Pick a date, then tap the free times on any court.
        </p>
        <Link href="/venues" className="inline-flex min-h-11 items-center text-sm font-semibold text-primary underline underline-offset-2 md:hidden">
          Browse all venues
        </Link>
      </div>
      <ResetOnLeave>
        <Suspense
          fallback={
            <div
              aria-hidden="true"
              className="h-64 animate-pulse rounded-card bg-border/40"
            />
          }
        >
          <SearchContent {...props} />
        </Suspense>
      </ResetOnLeave>
    </div>
  );
}
