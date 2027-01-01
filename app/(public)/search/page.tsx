import type { Metadata } from "next";
import Link from "next/link";
import { io } from "next/cache";
import { Suspense } from "react";
import { RefreshOnReturn } from "@/components/venues/RefreshOnReturn";
import { SearchPanel } from "@/components/venues/SearchPanel";
import { SlotResults } from "@/components/venues/SlotResults";
import { Alert } from "@/components/ui/Alert";
import { buttonClasses } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { hoursLabel } from "@/lib/bookings/status";
import { hour12 } from "@/lib/schedule";
import { fitsAt, groupByVenue, isRealDate, parseSearchParams, searchHref, type SearchParams } from "@/lib/search";
import { addDaysToDateString, formatManila, manilaDateHourToUtc, manilaDateString, manilaHour } from "@/lib/time";
import { getVenueSummaries, searchCourtDays, type CourtDay } from "@/lib/venues/queries";

export const metadata: Metadata = {
  title: "Find a court",
  description:
    "Pickleball courts in Alaminos City that are free when you want to play, with the total price.",
};

type Props = PageProps<"/search">;

/** Whether every hour of the searched time is free on this court, past midnight too. */
function windowFree(r: CourtDay, p: SearchParams): boolean {
  return fitsAt([...r.cells, ...r.overnight], p.start, p.hours);
}

function longDate(date: string): string {
  const otherYear = date.slice(0, 4) !== manilaDateString(new Date()).slice(0, 4);
  return formatManila(manilaDateHourToUtc(date, 12), otherYear ? "EEE, MMM d, yyyy" : "EEE, MMM d");
}

/** Why there is nothing to show, and what to do about it. */
function NoResults({
  p,
  openThrough,
  gone,
  closed,
}: {
  p: SearchParams;
  openThrough: string | null;
  /** The searched day is today and its time has passed. */
  gone: boolean;
  closed: boolean;
}) {
  const filtered = p.venue !== null || p.setting !== "any" || p.lights || p.max !== null;
  const notOpen = openThrough !== null && p.date > openThrough;
  const next = addDaysToDateString(p.date, 1);
  const message =
    openThrough === null
      ? "No courts are taking bookings yet."
      : notOpen
        ? `Booking isn't open for ${longDate(p.date)} yet. It's open through ${longDate(openThrough)}.`
        : filtered
          ? `No court matching your filters has a free time on ${longDate(p.date)}.`
          : gone
            ? "No courts have any free times left today."
            : closed
              ? `Courts are closed at ${hour12(p.start)}, and nothing else is free on ${longDate(p.date)}.`
              : `Every court is booked or closed on ${longDate(p.date)}.`;
  const link = buttonClasses({ variant: "secondary" });
  return (
    <Card className="space-y-3 text-center">
      <p className="font-medium">{message}</p>
      <div className="flex flex-wrap justify-center gap-2">
        {filtered && (
          <Link href={searchHref({ ...p, venue: null, setting: "any", lights: false, max: null })} className={link}>
            Clear filters
          </Link>
        )}
        {openThrough !== null && next <= openThrough && (
          <Link href={searchHref({ ...p, date: next })} className={link}>
            Try the next day
          </Link>
        )}
        <Link href="/venues" className={link}>
          Browse all venues
        </Link>
      </div>
    </Card>
  );
}

async function SearchContent({ searchParams }: Props) {
  const raw = await searchParams;
  // Defaults depend on the current time: render at request time.
  await io();
  const now = new Date();
  const p = parseSearchParams(raw, now);
  // Without a date in the address, today's free times show, with nothing preselected.
  const rawDate = String(Array.isArray(raw.date) ? raw.date[0] : (raw.date ?? ""));
  const explicit = isRealDate(rawDate);
  const today = manilaDateString(now);
  const past = p.date < today;
  // The searched hour has already started today.
  const gone = p.date === today && p.start <= manilaHour(now);
  const [day, summaries] = await Promise.all([past ? null : searchCourtDays(p), p.venue ? getVenueSummaries() : null]);
  const results = day?.results ?? [];
  // Courts with the whole searched time free come first.
  const ordered = explicit ? [...results].sort((a, b) => Number(windowFree(b, p)) - Number(windowFree(a, p))) : results;
  const groups = groupByVenue(ordered);
  const fitting = results.filter((r) => windowFree(r, p)).length;
  const query = searchHref(p);

  return (
    <div className="space-y-4" data-searched={explicit || undefined}>
      <SearchPanel
        key={`${query}-${explicit}`}
        p={p}
        explicit={explicit}
        today={today}
        nowHour={manilaHour(now)}
        openThrough={day?.openThrough ?? null}
        venueName={summaries?.find((v) => v.id === p.venue)?.name ?? null}
      />

      {past ? (
        <Alert tone="warning">That date has already passed. Pick today or later.</Alert>
      ) : (
        <section aria-labelledby="results-heading" className="space-y-3">
          <h2 id="results-heading" className="text-lg font-bold">
            {explicit
              ? `${longDate(p.date)} · ${hour12(p.start)} · ${hoursLabel(p.hours)}: ${fitting === 0 ? "no court free" : `${fitting} ${fitting === 1 ? "court" : "courts"} free`}`
              : `Free times ${p.date === today ? "today, " : "on "}${longDate(p.date)}`}
          </h2>
          {explicit && results.length > 0 && fitting === 0 && (
            <Alert tone="warning">
              {gone
                ? `${hour12(p.start)} today has already passed.`
                : day?.closedAtStart
                  ? `Courts are closed at ${hour12(p.start)}.`
                  : `No court is free at ${hour12(p.start)} for ${hoursLabel(p.hours)}.`}{" "}
              Here are the other times that day.
            </Alert>
          )}
          {results.length === 0 ? (
            <NoResults p={p} openThrough={day?.openThrough ?? null} gone={gone} closed={!!day?.closedAtStart} />
          ) : (
            <SlotResults key={`${query}-${explicit}`} groups={groups} p={p} explicit={explicit} />
          )}
          <Link href="/map" className="inline-flex min-h-11 items-center text-sm font-semibold text-primary underline underline-offset-2 md:hidden">
            View the map
          </Link>
        </section>
      )}
    </div>
  );
}

function SearchSkeleton() {
  return (
    <div role="status" className="space-y-3">
      <p className="text-sm font-medium text-muted">Checking free courts…</p>
      <div aria-hidden="true" className="h-40 animate-pulse rounded-card bg-border/40" />
      <div aria-hidden="true" className="h-64 animate-pulse rounded-card bg-border/40" />
    </div>
  );
}

export default function SearchPage(props: Props) {
  return (
    <div className="group space-y-4">
      <div>
        <h1 className="text-3xl font-bold">Find a court</h1>
        {/* Once searched, phones give this room to the results. */}
        <div className="group-has-[[data-searched]]:max-md:hidden">
          <p className="mt-1 text-muted">Tap a time to book it.</p>
          <Link href="/venues" className="inline-flex min-h-11 items-center text-sm font-semibold text-primary underline underline-offset-2 md:hidden">
            Browse all venues
          </Link>
        </div>
      </div>
      <RefreshOnReturn />
      <Suspense fallback={<SearchSkeleton />}>
        <SearchContent {...props} />
      </Suspense>
    </div>
  );
}
