import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/auth/RoleGate";
import { LinkTabs } from "@/components/booking/BookingBits";
import { LiveBookings } from "@/components/booking/LiveBookings";
import { OwnerCalendarGrid, OwnerCalendarLegend } from "@/components/owner/OwnerCalendarGrid";
import { AutoSubmitDate, AutoSubmitSelect } from "@/components/owner/AutoSubmit";
import { OwnerMonthGrid } from "@/components/owner/OwnerMonthGrid";
import { AddWalkInButton, WalkInNotice } from "@/components/owner/WalkIn";
import { Alert } from "@/components/ui/Alert";
import { Button, buttonClasses, LinkButton } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Label } from "@/components/ui/Label";
import { requireRole } from "@/lib/auth/guards";
import { getOwnerBookings } from "@/lib/bookings/queries";
import { getOwnerVenueCourts } from "@/lib/closures/queries";
import { buildColumnCells, countBookings, monthRange, shiftMonth, type GridColumn } from "@/lib/owner/calendar";
import { getCalendarBookings, getCourtWeeks } from "@/lib/owner/calendar-queries";
import { openSlot } from "@/lib/owner/walk-in-slots";
import {
  addDaysToDateString,
  formatManila,
  manilaDateHourToUtc,
  manilaDateString,
  startOfManilaWeek,
  weekDates,
} from "@/lib/time";
import { PageHeader } from "@/components/owner/PageHeader";

export const metadata: Metadata = { title: "Calendar" };

type View = "day" | "week" | "month";

/** `court` value for the day view's side-by-side overview. */
const ALL_COURTS = "all";

function one(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v) ?? "";
}

function validDate(s: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const d = new Date(`${s}T12:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s ? null : s;
}

function href(p: { venue: string; date: string; view: View; court: string }): string {
  const q = new URLSearchParams({ venue: p.venue, date: p.date, view: p.view, court: p.court });
  return `/owner/calendar?${q}`;
}

function dateLabel(date: string, fmt: string): string {
  return formatManila(manilaDateHourToUtc(date, 12), fmt);
}

async function OwnerCalendarContent({ searchParams }: PageProps<"/owner/calendar">) {
  const { userId } = await requireRole("owner", "/owner/calendar");
  const sp = await searchParams;
  const [venues, requests] = await Promise.all([getOwnerVenueCourts(userId), getOwnerBookings(userId, "requests")]);

  if (venues.length === 0 || venues.every((v) => v.courts.length === 0)) {
    return (
      <div className="space-y-4">
        <PageHeader title="Calendar" />
        <Card className="space-y-3 text-center">
          <p className="font-semibold">No courts yet</p>
          <p className="text-pretty text-sm text-muted">Add a venue and its courts to see their schedule here.</p>
          <LinkButton href={venues.length === 0 ? "/owner/venues/new" : `/owner/venues/${venues[0].id}?section=courts`} className="mx-auto">
            {venues.length === 0 ? "Add a venue" : "Add a court"}
          </LinkButton>
        </Card>
      </div>
    );
  }

  const today = manilaDateString(new Date());
  const venue = venues.find((v) => v.id === one(sp.venue) && v.courts.length > 0) ?? venues.find((v) => v.courts.length > 0)!;
  const view: View = one(sp.view) === "week" ? "week" : one(sp.view) === "month" ? "month" : "day";
  // A day opens on every court, so a request on the second one isn't missed.
  const allCourts = view === "day" && venue.courts.length > 1 && !venue.courts.some((c) => c.id === one(sp.court));
  const court = venue.courts.find((c) => c.id === one(sp.court)) ?? venue.courts[0];
  const courtParam = allCourts ? ALL_COURTS : court.id;
  const date = validDate(one(sp.date)) ?? today;
  const weekStart = startOfManilaWeek(manilaDateHourToUtc(date, 12));
  const month = monthRange(date);

  // One column per court (all-courts day) or per date of the chosen court.
  let columns: GridColumn[];
  if (allCourts) {
    const ids = venue.courts.map((c) => c.id);
    const [weeks, bookings] = await Promise.all([
      getCourtWeeks(ids, weekStart),
      getCalendarBookings(ids, date, addDaysToDateString(date, 1)),
    ]);
    columns = venue.courts.map((c) => ({
      key: c.id,
      courtId: c.id,
      label: c.name,
      sublabel: c.is_active ? undefined : "Inactive",
      cells: buildColumnCells(weeks.get(c.id) ?? [], date, c.id, bookings),
    }));
  } else {
    const weekStarts = view === "month" ? month.weekStarts : [weekStart];
    const days = view === "day" ? [date] : weekStarts.flatMap(weekDates);
    const [weeks, bookings] = await Promise.all([
      Promise.all(weekStarts.map((w) => getCourtWeeks([court.id], w))),
      getCalendarBookings([court.id], days[0], addDaysToDateString(days[days.length - 1], 1)),
    ]);
    const cells = weeks.flatMap((w) => w.get(court.id) ?? []);
    // The month grid shows neighbouring days to fill its rows; they stay out of the totals.
    const shown = view === "month" ? days.filter((d) => d >= month.first && d <= month.last) : days;
    columns = shown.map((d) => ({
      key: d,
      courtId: court.id,
      label: view === "day" ? court.name : dateLabel(d, "EEE"),
      sublabel: view === "day" ? undefined : `${dateLabel(d, "MMM d")}${d === today ? " · Today" : ""}`,
      cells: buildColumnCells(cells, d, court.id, bookings),
    }));
  }

  const step = (n: 1 | -1) =>
    view === "month" ? shiftMonth(date, n) : addDaysToDateString(date, view === "week" ? 7 * n : n);
  const atToday = view === "month" ? date.slice(0, 7) === today.slice(0, 7) : date === today;

  const counts = countBookings(columns);
  const total = counts.confirmed + counts.pending + counts.openPlay;
  const now = new Date();
  const nowSlot = new Date(Math.floor(now.getTime() / 3_600_000) * 3_600_000).toISOString();
  const title =
    view === "day"
      ? `${dateLabel(date, "EEEE, MMM d")}${date === today ? " (today)" : ""}`
      : view === "week"
        ? `Week of ${dateLabel(weekStart, "MMM d")} – ${dateLabel(addDaysToDateString(weekStart, 6), "MMM d")}`
        : dateLabel(date, "MMMM yyyy");

  const venuesWithCourts = venues.filter((v) => v.courts.length > 0);
  const inactive = !allCourts && !court.is_active ? court : null;
  const waiting = (courtId: string) => requests.filter((r) => r.court_id === courtId).length || undefined;
  const slots =
    view === "month"
      ? []
      : columns.flatMap((col) =>
          col.cells.flatMap((c) => {
            const slot = openSlot(col, c.hour, nowSlot);
            return slot ? [slot] : [];
          }),
        );
  const pastShown = view !== "month" && columns.some((col) => col.cells.some((c) => c.state === "past" && c.rate !== null));
  const here = href({ venue: venue.id, date, view, court: courtParam });

  return (
    <div className="space-y-3">
      <LiveBookings />
      <PageHeader
        title="Calendar"
        compact
        description="Tap a booking to manage it, or an open hour to add a walk-in."
        actions={
          view === "month" ? (
            <LinkButton href={href({ venue: venue.id, date: today, view: "day", court: courtParam })} variant="secondary">
              Add walk-in
            </LinkButton>
          ) : (
            <AddWalkInButton slots={slots} day={title} className={buttonClasses({ variant: "secondary" })} />
          )
        }
      />
      <WalkInNotice />

      <LinkTabs
        variant="segmented"
        label="Calendar view"
        items={(["day", "week", "month"] as const).map((v) => ({
          href: href({ venue: venue.id, date, view: v, court: courtParam }),
          label: v === "day" ? "Day" : v === "week" ? "Week" : "Month",
          active: view === v,
        }))}
      />

      {venuesWithCourts.length > 1 && (
        <form method="get" action="/owner/calendar" className="flex items-end gap-3">
          <input type="hidden" name="view" value={view} />
                    <input type="hidden" name="date" value={date} />
          <div className="min-w-48 flex-1 sm:flex-none">
            <Label htmlFor="cal-venue" className="sr-only">Venue</Label>
            <AutoSubmitSelect id="cal-venue" name="venue" defaultValue={venue.id}>
              {venuesWithCourts.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
            </AutoSubmitSelect>
          </div>
          <noscript>
            <Button type="submit" variant="secondary">
              Show
            </Button>
          </noscript>
        </form>
      )}

      {venue.courts.length > 1 && (
        <LinkTabs variant="underline"
          label="Court"
          items={[
            ...(view === "day"
              ? [{ href: href({ venue: venue.id, date, view, court: ALL_COURTS }), label: "All courts", active: allCourts }]
              : []),
            ...venue.courts.map((c) => ({
              href: href({ venue: venue.id, date, view, court: c.id }),
              label: c.is_active ? c.name : `${c.name} (inactive)`,
              count: waiting(c.id),
              active: !allCourts && c.id === court.id,
            })),
          ]}
        />
      )}

      <div className="flex items-center gap-2">
        <Link
          href={href({ venue: venue.id, date: step(-1), view, court: courtParam })}
          aria-label={`Previous ${view}`}
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary-light text-2xl font-bold text-primary hover:bg-sea"
        >
          ‹
        </Link>
        <form
          method="get"
          action="/owner/calendar"
          className="flex min-w-0 flex-1 items-center rounded-2xl border border-border bg-surface shadow-sm"
        >
          <input type="hidden" name="view" value={view} />
          <input type="hidden" name="court" value={courtParam} />
          <input type="hidden" name="venue" value={venue.id} />
          <label htmlFor="cal-date" className="sr-only">
            Date
          </label>
          <AutoSubmitDate
            key={date}
            id="cal-date"
            name="date"
            defaultValue={date}
            className="h-12 min-w-0 flex-1 rounded-2xl bg-transparent px-3 text-base font-semibold"
          />
          <noscript>
            <button type="submit" className="h-12 px-4 text-sm font-semibold text-primary">
              Go
            </button>
          </noscript>
        </form>
        <Link
          href={href({ venue: venue.id, date: step(1), view, court: courtParam })}
          aria-label={`Next ${view}`}
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary-light text-2xl font-bold text-primary hover:bg-sea"
        >
          ›
        </Link>
        {!atToday && (
          <Link
            href={href({ venue: venue.id, date: today, view, court: courtParam })}
            className="inline-flex min-h-11 items-center px-2 text-base font-bold text-primary underline underline-offset-4"
          >
            Today
          </Link>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-1 text-base font-bold">
          {title}
          {venuesWithCourts.length === 1 && <span className="font-medium text-muted"> · {venue.name}</span>}
        </h2>
        <span className="rounded-full bg-booked-soft px-3 py-1 text-sm font-bold text-booked">
          {total} {total === 1 ? "booking" : "bookings"}
        </span>
        {counts.pending > 0 && (
          <span className="rounded-full bg-pending-soft px-3 py-1 text-sm font-bold text-pending">
            {counts.pending} waiting for you
          </span>
        )}
        {counts.openPlay > 0 && (
          <span className="rounded-full bg-openplay-soft px-3 py-1 text-sm font-bold text-openplay">
            {counts.openPlay} Open Play
          </span>
        )}
      </div>

      {inactive && (
        <Alert tone="warning">
          {inactive.name} is turned off, so no one can book it.{" "}
          <Link href={`/owner/courts/${inactive.id}`} className="font-semibold underline">
            Turn this court on
          </Link>
        </Alert>
      )}

      {view === "month" ? (
        <OwnerMonthGrid
          days={columns.map((c) => ({ date: c.key, cells: c.cells }))}
          today={today}
          dayHref={(d) => href({ venue: venue.id, date: d, view: "day", court: court.id })}
        />
      ) : (
        <>
          <OwnerCalendarGrid
            columns={columns}
            nowSlot={nowSlot}
            focusKey={`${view}|${date}|${courtParam}|${venue.id}`}
            focusColumn={view === "week" ? date : undefined}
            from={here}
          />
          {pastShown && (
            <p className="text-sm text-muted">Walk-ins can be added from the current hour on. Earlier hours can&apos;t be recorded.</p>
          )}
          <OwnerCalendarLegend />
        </>
      )}
    </div>
  );
}

export default function OwnerCalendarPage(props: PageProps<"/owner/calendar">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <OwnerCalendarContent {...props} />
    </Suspense>
  );
}
