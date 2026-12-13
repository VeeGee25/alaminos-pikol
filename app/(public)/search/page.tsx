import type { Metadata } from "next";
import Link from "next/link";
import { io } from "next/cache";
import { Suspense } from "react";
import { Icon } from "@/components/layout/Icon";
import { RatingSummary } from "@/components/reviews/ReviewBits";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { buttonClasses } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { Select } from "@/components/ui/Select";
import { bookingTimeLabel, hoursLabel } from "@/lib/bookings/status";
import { hour12, peso } from "@/lib/schedule";
import { groupByVenue, MAX_SEARCH_HOURS, parseSearchParams, type SearchParams } from "@/lib/search";
import { venuePhotoUrl } from "@/lib/storage";
import { manilaDateHourToUtc, manilaDateString } from "@/lib/time";
import { getVenueSummaries, searchCourts, type CourtSearchResult, type VenueSummary } from "@/lib/venues/queries";

export const metadata: Metadata = {
  title: "Find a court",
  description: "Pickleball courts in Alaminos City that are free when you want to play, with the total price.",
};

type Props = PageProps<"/search">;

function SearchForm({ p, venues, today }: { p: SearchParams; venues: VenueSummary[]; today: string }) {
  return (
    <form action="/search" method="get" aria-label="Search courts" className="space-y-4 rounded-card border border-border bg-surface p-4 md:p-5">
      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <Label htmlFor="s-date" className="text-xs">
            Date
          </Label>
          <Input id="s-date" name="date" type="date" min={today} defaultValue={p.date} required className="text-sm" />
        </div>
        <div>
          <Label htmlFor="s-start" className="text-xs">
            Start time
          </Label>
          <Select id="s-start" name="start" defaultValue={String(p.start)}>
            {Array.from({ length: 24 }, (_, h) => (
              <option key={h} value={h}>
                {hour12(h)}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label htmlFor="s-hours" className="text-xs">
            How long
          </Label>
          <Select id="s-hours" name="hours" defaultValue={String(p.hours)}>
            {Array.from({ length: MAX_SEARCH_HOURS }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>
                {hoursLabel(n)}
              </option>
            ))}
          </Select>
        </div>
      </div>

      <details className="group" open={p.setting !== "any" || p.lights || p.max !== null || !!p.venue || p.sort !== "price"}>
        <summary className="inline-flex min-h-11 cursor-pointer items-center gap-1 text-sm font-semibold text-primary">
          Filters and sorting
        </summary>
        <div className="mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <Label htmlFor="s-setting" className="text-xs">
              Indoor or outdoor
            </Label>
            <Select id="s-setting" name="setting" defaultValue={p.setting}>
              <option value="any">Either</option>
              <option value="indoor">Indoor / covered</option>
              <option value="outdoor">Outdoor</option>
            </Select>
          </div>
          <div>
            <Label htmlFor="s-max" className="text-xs">
              Max total (₱)
            </Label>
            <Input id="s-max" name="max" type="number" inputMode="numeric" min={1} step={1} defaultValue={p.max ?? ""} placeholder="Any" className="text-sm" />
          </div>
          <div>
            <Label htmlFor="s-venue" className="text-xs">
              Venue
            </Label>
            <Select id="s-venue" name="venue" defaultValue={p.venue ?? ""}>
              <option value="">All venues</option>
              {venues.map((v) => (
                <option key={v.id ?? v.slug} value={v.id ?? ""}>
                  {v.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="s-sort" className="text-xs">
              Sort by
            </Label>
            <Select id="s-sort" name="sort" defaultValue={p.sort}>
              <option value="price">Lowest price</option>
              <option value="price_desc">Highest price</option>
              <option value="rating">Best rated</option>
              <option value="venue">Venue name</option>
            </Select>
          </div>
          <label className="flex min-h-11 items-center gap-2 text-sm font-medium sm:col-span-2 lg:col-span-4">
            <input type="checkbox" name="lights" value="1" defaultChecked={p.lights} className="h-4 w-4 accent-primary" />
            Has lights for night play
          </label>
        </div>
      </details>

      <button type="submit" className={buttonClasses({ className: "w-full sm:w-auto" })}>
        <Icon name="search" className="h-4 w-4" />
        Find courts
      </button>
    </form>
  );
}

function courtHref(r: CourtSearchResult): string {
  return `/venues/${r.venue_slug}/courts/${r.court_id}?start=${encodeURIComponent(new Date(r.starts_at).toISOString())}&hours=${r.hours}`;
}

/** One venue with every court that's free for the whole time, each with its total and a Book link. */
function VenueResultCard({ courts }: { courts: CourtSearchResult[] }) {
  const v = courts[0];
  const cheapest = Math.min(...courts.map((c) => c.total));
  return (
    <article aria-labelledby={`venue-${v.venue_id}`} className="overflow-hidden rounded-card border border-border bg-surface">
      <header className="flex gap-4 border-b border-border p-4">
        <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-lg bg-primary-light sm:h-24 sm:w-32">
          {v.cover_path ? (
            // eslint-disable-next-line @next/next/no-img-element -- static or storage-hosted venue photo
            <img src={venuePhotoUrl(v.cover_path)} alt="" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" />
          ) : (
            <div className="absolute inset-0 flex items-center justify-center text-primary">
              <Icon name="store" className="h-8 w-8" />
            </div>
          )}
        </div>
        <div className="min-w-0 flex-1 space-y-1">
          <h3 id={`venue-${v.venue_id}`} className="text-lg font-bold">
            <Link href={`/venues/${v.venue_slug}`} className="hover:underline">
              {v.venue_name}
            </Link>
          </h3>
          <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm text-muted">
            <span className="inline-flex items-center gap-1">
              <Icon name="pin" className="h-3.5 w-3.5" />
              {v.barangay}, Alaminos City
            </span>
            <RatingSummary avg={v.avg_rating} count={v.review_count} compact />
          </p>
          <p className="text-sm">
            <span className="font-semibold">
              {courts.length} {courts.length === 1 ? "court" : "courts"} free
            </span>
            <span className="text-muted">
              {" "}
              · {courts.length > 1 ? "from " : ""}
              {peso(cheapest)} for {hoursLabel(v.hours)}
            </span>
          </p>
        </div>
      </header>
      <ul className="divide-y divide-border">
        {courts.map((r) => (
          <li key={r.court_id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <div className="min-w-0 space-y-1">
              <p className="font-semibold">{r.court_name}</p>
              <div className="flex flex-wrap gap-1.5">
                <Badge>{r.is_indoor ? "Indoor" : "Outdoor"}</Badge>
                {r.has_lights && <Badge>Lights</Badge>}
                {r.surface && <Badge>{r.surface}</Badge>}
              </div>
            </div>
            <div className="flex items-center gap-4">
              <p className="text-right text-sm text-muted">
                <span className="text-lg font-bold text-text">{peso(r.total)}</span>
                {Number(r.min_rate) !== Number(r.max_rate) && (
                  <span className="block text-xs">
                    {peso(Number(r.min_rate))}–{peso(Number(r.max_rate))}/hr
                  </span>
                )}
              </p>
              <Link
                href={courtHref(r)}
                aria-label={`Book ${r.court_name} at ${r.venue_name}`}
                className={buttonClasses()}
              >
                Book
              </Link>
            </div>
          </li>
        ))}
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
  const today = manilaDateString(now);
  const startsAt = manilaDateHourToUtc(p.date, p.start);
  const past = startsAt <= now;
  const [venues, results] = await Promise.all([getVenueSummaries(), past ? [] : searchCourts(p)]);
  const groups = groupByVenue(results);
  const rangeLabel = bookingTimeLabel(startsAt, new Date(startsAt.getTime() + p.hours * 3600_000));

  return (
    <div className="space-y-5">
      <SearchForm p={p} venues={venues} today={today} />

      {past ? (
        <Alert tone="warning">That time has already started. Pick a later time.</Alert>
      ) : (
        <section aria-labelledby="results-heading" className="space-y-3">
          <h2 id="results-heading" className="text-sm text-muted" aria-live="polite">
            <span className="font-semibold text-text">
              {results.length} {results.length === 1 ? "court" : "courts"} free
              {groups.length > 0 && ` at ${groups.length} ${groups.length === 1 ? "venue" : "venues"}`}
            </span>{" "}
            · {rangeLabel} ({hoursLabel(p.hours)})
          </h2>
          {results.length === 0 ? (
            <Card className="space-y-2 text-center">
              <p className="font-medium">No courts are free for that whole time.</p>
              <p className="text-sm text-muted">Try a different start time, fewer hours, or remove some filters.</p>
              <Link href="/venues" className="text-sm font-semibold text-primary hover:underline">
                Browse all venues
              </Link>
            </Card>
          ) : (
            <ul className="grid items-start gap-4 lg:grid-cols-2">
              {groups.map((g) => (
                <li key={g.venueId}>
                  <VenueResultCard courts={g.courts} />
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
        <p className="mt-1 text-muted">Courts free for your whole time, with the total price.</p>
      </div>
      <Suspense fallback={<div aria-hidden="true" className="h-64 animate-pulse rounded-card bg-border/40" />}>
        <SearchContent {...props} />
      </Suspense>
    </div>
  );
}
