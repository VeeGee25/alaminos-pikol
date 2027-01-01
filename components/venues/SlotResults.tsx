"use client";

import Link from "next/link";
import { useState } from "react";
import { Icon } from "@/components/layout/Icon";
import { RatingSummary } from "@/components/reviews/ReviewBits";
import { Button, LinkButton } from "@/components/ui/Button";
import { hoursLabel } from "@/lib/bookings/status";
import {
  isSelected,
  selectCell,
  selectionTotal,
  validSelection,
  type Selection,
  type WeekCell,
} from "@/lib/bookings/week";
import { cn } from "@/lib/cn";
import { hour12, peso } from "@/lib/schedule";
import { fitsAt, nearestStarts, searchHref, type SearchParams, type VenueGroup } from "@/lib/search";
import { venuePhotoUrl } from "@/lib/storage";
import { formatManila, manilaDateHourToUtc } from "@/lib/time";
import type { CourtDay } from "@/lib/venues/queries";

interface Pick {
  courtId: string;
  selection: Selection;
}

const STATE_WORD: Partial<Record<WeekCell["state"], string>> = {
  booked: "Booked",
  pending: "Held",
  closed: "Closed",
  unavailable: "Not yet",
};

const allCells = (court: CourtDay) => [...court.cells, ...court.overnight];

const tile =
  "flex min-h-14 w-full flex-col items-center justify-center rounded-xl px-2 py-1.5 text-sm font-bold ring-1 ring-inset transition-colors";
const tileFree = "bg-surface text-text ring-border hover:bg-primary-light hover:ring-primary/40";
const tileOn = "bg-primary text-on-primary ring-primary";
const tileGrid = "grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6";

/** One court: the start times that fit the search, and every hour on request. */
function CourtTimes({
  court,
  p,
  explicit,
  selection,
  onPick,
}: {
  court: CourtDay;
  p: SearchParams;
  explicit: boolean;
  selection: Selection | null;
  onPick: (next: Selection | null, replaced: boolean) => void;
}) {
  const [showAll, setShowAll] = useState(false);
  const cells = allCells(court);
  const free = fitsAt(cells, p.start, p.hours);
  const starts = nearestStarts(cells, p.start, p.hours);
  const sessions = cells.flatMap((c, i) =>
    c.state === "open_play" && c.spotsLeft && i >= p.start && i < p.start + p.hours ? [c] : [],
  );
  const label = `${court.court_name}, ${court.venue_name}`;
  const listId = `times-${court.court_id}`;
  // A pick made from "All times" may not be one of the short list.
  const open = showAll || starts.length === 0;

  function tap(index: number) {
    const next = selectCell(cells, selection, index);
    const replaced =
      !!selection &&
      (index < selection.start || index >= selection.start + selection.count) &&
      next?.start === index &&
      next.count === 1;
    onPick(next, replaced);
  }

  return (
    <li className="space-y-3 p-4 md:p-5">
      <div>
        <h4 className="flex items-center gap-2 text-lg font-bold">
          <Icon name="court" className="h-6 w-6 text-primary" />
          {court.court_name}
        </h4>
        <p className="text-sm text-muted">
          {[court.is_indoor ? "Indoor" : "Outdoor", court.has_lights && "Lights", court.surface].filter(Boolean).join(" · ")}
        </p>
        {explicit && (
          <p className={cn("mt-1 flex items-center gap-1.5 text-sm font-semibold", free ? "text-primary" : "text-muted")}>
            <Icon name={free ? "check" : "info"} className="h-4 w-4 shrink-0" />
            {free ? `Free at ${hour12(p.start)} for ${hoursLabel(p.hours)}` : `Not free at ${hour12(p.start)} for ${hoursLabel(p.hours)}`}
          </p>
        )}
      </div>

      <div id={listId} className="space-y-3">
        {!open && (
          <>
            <p className="text-sm font-semibold">Start times for {hoursLabel(p.hours)}</p>
            <ul className={tileGrid} aria-label={`Start times at ${label}`}>
              {starts.map((i) => {
                const on = selection?.start === i && selection.count === p.hours;
                const total = selectionTotal(cells, { start: i, count: p.hours });
                return (
                  <li key={cells[i].slotStart}>
                    <button
                      type="button"
                      aria-pressed={on}
                      onClick={() => onPick(on ? null : { start: i, count: p.hours }, false)}
                      className={cn(tile, on ? tileOn : tileFree)}
                    >
                      <span className="inline-flex items-center gap-1">
                        {on && <Icon name="check" className="h-4 w-4" />}
                        {hour12(cells[i].hour)}
                      </span>
                      <span className={cn("font-medium tabular-nums", on ? "text-on-primary/85" : "text-muted")}>{peso(total)}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        )}
        {!open && sessions.length > 0 && (
          <ul className="flex flex-wrap gap-2">
            {sessions.map((c) => (
              <li key={c.slotStart}>
                <Link href={`/open-play/${c.openPlayId}`} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-accent/40 px-4 text-sm font-semibold">
                  <Icon name="users" className="h-4 w-4" />
                  Open Play at {hour12(c.hour)}: join, {c.spotsLeft} {c.spotsLeft === 1 ? "spot" : "spots"}
                </Link>
              </li>
            ))}
          </ul>
        )}

        {open && (
          <>
            <p className="text-sm text-muted">Tap an hour. For a longer game, tap the last hour too.</p>
            <ul className={tileGrid} aria-label={`All times at ${label}`}>
              {cells.map((c, i) => {
                if (c.state === "past" || c.state === "outside") return null;
                const next = c.day !== cells[0].day && <span className="text-xs font-medium">next day</span>;
                if (c.state === "open_play" && c.spotsLeft) {
                  return (
                    <li key={c.slotStart}>
                      <Link href={`/open-play/${c.openPlayId}`} className={cn(tile, "bg-accent/40 ring-border")}>
                        <span>{hour12(c.hour)}</span>
                        {next}
                        <span className="font-medium">Join · {c.spotsLeft}</span>
                      </Link>
                    </li>
                  );
                }
                if (c.state !== "available") {
                  return (
                    <li key={c.slotStart} className={cn(tile, "bg-background text-muted ring-border")}>
                      <span>{hour12(c.hour)}</span>
                      {next}
                      <span className="font-medium">{STATE_WORD[c.state] ?? "Full"}</span>
                    </li>
                  );
                }
                const on = isSelected(selection, i);
                return (
                  <li key={c.slotStart}>
                    <button type="button" aria-pressed={on} onClick={() => tap(i)} className={cn(tile, on ? tileOn : tileFree)}>
                      <span className="inline-flex items-center gap-1">
                        {on && <Icon name="check" className="h-4 w-4" />}
                        {hour12(c.hour)}
                      </span>
                      {next}
                      <span className={cn("font-medium tabular-nums", on ? "text-on-primary/85" : "text-muted")}>{peso(c.rate ?? 0)}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>

      {starts.length > 0 && (
        <Button variant="ghost" className="px-3" aria-expanded={showAll} aria-controls={listId} onClick={() => setShowAll((s) => !s)}>
          {showAll ? "Fewer times" : "All times"}
          <Icon name="chevronDown" className={cn("h-4 w-4", showAll && "rotate-180")} />
        </Button>
      )}
    </li>
  );
}

/** Search results by venue, with one pick across all courts and one bar to continue with it. */
export function SlotResults({
  groups,
  p,
  explicit,
}: {
  groups: VenueGroup<CourtDay>[];
  p: SearchParams;
  explicit: boolean;
}) {
  const courts = groups.flatMap((g) => g.courts);
  // Preselect the searched time on the first court that has all of it.
  const [pick, setPick] = useState<Pick | null>(() => {
    const first = explicit ? courts.find((c) => fitsAt(allCells(c), p.start, p.hours)) : undefined;
    return first ? { courtId: first.court_id, selection: { start: p.start, count: p.hours } } : null;
  });
  const [replaced, setReplaced] = useState(false);

  const court = courts.find((c) => c.court_id === pick?.courtId);
  const cells = court ? allCells(court) : [];
  const selection = pick && court ? validSelection(cells, pick.selection) : null;
  const lost = !!pick && !selection;
  const startCell = selection ? cells[selection.start] : null;
  const end = startCell ? new Date(new Date(startCell.slotStart).getTime() + selection!.count * 3600_000) : null;
  const range = startCell ? `${formatManila(startCell.slotStart, "h a")} – ${formatManila(end!, "h a")}` : "";
  const total = selectionTotal(cells, selection);
  const message = lost
    ? "Someone just booked part of the hours you picked. Please choose again."
    : replaced
      ? "Hours must be back to back, up to 12. Started again from this hour."
      : null;

  const when = explicit ? encodeURIComponent(manilaDateHourToUtc(p.date, p.start).toISOString()) : null;

  return (
    <div className="space-y-4">
      <ul className="grid gap-4">
        {groups.map((g) => {
          const v = g.courts[0];
          const rates = g.courts.filter((c) => c.freeCount > 0).map((c) => c.total);
          const fits = when && fitsAt(allCells(v), p.start, p.hours);
          // `from` lets the venue page lead back to these results with their filters.
          const venueHref = `/venues/${v.venue_slug}?${when ? `court=${v.court_id}&start=${when}${fits ? `&hours=${p.hours}` : ""}&` : ""}from=${encodeURIComponent(searchHref(p))}`;
          return (
            <li key={g.venueId}>
              <article aria-labelledby={`venue-${g.venueId}`} className="overflow-hidden rounded-card border border-border bg-surface">
                <Link href={venueHref} className="flex items-center gap-3 border-b border-border p-3 hover:bg-primary-light/30 md:gap-6 md:p-5">
                  <div className="relative h-14 w-16 shrink-0 overflow-hidden rounded-xl bg-primary-light sm:h-24 sm:w-40">
                    {v.cover_path ? (
                      // eslint-disable-next-line @next/next/no-img-element -- static or storage-hosted venue photo
                      <img src={venuePhotoUrl(v.cover_path)} alt="" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-contain" />
                    ) : (
                      <span className="absolute inset-0 flex items-center justify-center text-primary">
                        <Icon name="store" className="h-8 w-8" />
                      </span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <h3 id={`venue-${g.venueId}`} className="text-lg font-extrabold md:text-2xl">
                      {v.venue_name}
                    </h3>
                    <p className="flex flex-wrap items-center gap-x-3 text-sm text-muted">
                      <span>
                        {v.barangay}
                        {rates.length > 0 && ` · from ${peso(Math.min(...rates))}/hr`}
                      </span>
                      <RatingSummary avg={v.avg_rating} count={v.review_count} compact />
                    </p>
                  </div>
                  <Icon name="chevronRight" className="h-6 w-6 shrink-0" label={`View ${v.venue_name}`} />
                </Link>
                <ul className="divide-y divide-border">
                  {g.courts.map((c) => (
                    <CourtTimes
                      key={c.court_id}
                      court={c}
                      p={p}
                      explicit={explicit}
                      selection={c.court_id === pick?.courtId ? selection : null}
                      onPick={(next, restarted) => {
                        setPick(next ? { courtId: c.court_id, selection: next } : null);
                        setReplaced(restarted);
                      }}
                    />
                  ))}
                </ul>
              </article>
            </li>
          );
        })}
      </ul>

      {/* Always mounted, so screen readers hear the first change too. */}
      <p className="sr-only" aria-live="polite">
        {[message, selection && court ? `${court.court_name}, ${range}, ${peso(total)}` : null].filter(Boolean).join(" ")}
      </p>

      {/* Sticky above the mobile tab bar, as on the court calendar. */}
      {(selection || message) && (
        <div className="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 md:bottom-4">
          <div className="space-y-2 rounded-card border border-primary/30 bg-surface p-3 shadow-lg">
            {message && (
              <p className="flex items-start gap-2 rounded-xl bg-pending-soft px-3 py-2 text-sm text-pending">
                <Icon name="info" className="mt-0.5 h-4 w-4 shrink-0" />
                {message}
              </p>
            )}
            {selection && court && startCell && (
              <>
                <div className="flex items-center gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">
                      {formatManila(startCell.slotStart, "EEE, MMM d")} · {range}
                    </p>
                    <p className="truncate text-xs text-muted">
                      {court.venue_name} · {court.court_name} · {hoursLabel(selection.count)}
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    className="min-w-11 px-2"
                    aria-label="Clear picked hours"
                    onClick={() => {
                      setPick(null);
                      setReplaced(false);
                    }}
                  >
                    <Icon name="x" />
                  </Button>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <p className="text-xl font-extrabold tabular-nums">{peso(total)}</p>
                  <LinkButton
                    href={`/venues/${court.venue_slug}/courts/${court.court_id}?start=${encodeURIComponent(startCell.slotStart)}&hours=${selection.count}`}
                    className="shrink-0"
                    aria-label={`Continue with ${court.court_name} at ${court.venue_name}, ${range}`}
                  >
                    Continue
                    <Icon name="chevronRight" className="h-4 w-4" />
                  </LinkButton>
                </div>
                <p className="text-xs text-muted">Pay after you play. The venue has 5 minutes to answer, or it&apos;s confirmed automatically.</p>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
