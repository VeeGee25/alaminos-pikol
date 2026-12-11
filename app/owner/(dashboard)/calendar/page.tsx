import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/auth/RoleGate";
import { LinkTabs } from "@/components/booking/BookingBits";
import { LiveBookings } from "@/components/booking/LiveBookings";
import { OwnerCalendarGrid, OwnerCalendarLegend } from "@/components/owner/OwnerCalendarGrid";
import { buttonClasses } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { Select } from "@/components/ui/Select";
import { requireRole } from "@/lib/auth/guards";
import { getOwnerVenueCourts } from "@/lib/closures/queries";
import { buildColumnCells, countBookings, type GridColumn } from "@/lib/owner/calendar";
import { getCalendarBookings, getCourtWeeks } from "@/lib/owner/calendar-queries";
import {
  addDaysToDateString,
  formatManila,
  manilaDateHourToUtc,
  manilaDateString,
  startOfManilaWeek,
  weekDates,
} from "@/lib/time";

export const metadata: Metadata = { title: "Calendar" };

type View = "day" | "week";

function one(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v) ?? "";
}

function validDate(s: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const d = new Date(`${s}T12:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s ? null : s;
}

function href(p: { venue: string; date: string; view: View; court?: string }): string {
  const q = new URLSearchParams({ venue: p.venue, date: p.date });
  if (p.view === "week") {
    q.set("view", "week");
    if (p.court) q.set("court", p.court);
  }
  return `/owner/calendar?${q}`;
}

function dateLabel(date: string, fmt: string): string {
  return formatManila(manilaDateHourToUtc(date, 12), fmt);
}

async function OwnerCalendarContent({ searchParams }: PageProps<"/owner/calendar">) {
  const { userId } = await requireRole("owner", "/owner/calendar");
  const sp = await searchParams;
  const venues = await getOwnerVenueCourts(userId);

  if (venues.length === 0 || venues.every((v) => v.courts.length === 0)) {
    return (
      <Card className="space-y-3 text-center">
        <p className="font-semibold">No courts yet</p>
        <p className="text-sm text-muted">Add a venue and its courts to see their schedule here.</p>
        <Link href="/owner/venues" className={buttonClasses({ className: "mx-auto" })}>
          Venues & courts
        </Link>
      </Card>
    );
  }

  const today = manilaDateString(new Date());
  const venue = venues.find((v) => v.id === one(sp.venue) && v.courts.length > 0) ?? venues.find((v) => v.courts.length > 0)!;
  const view: View = one(sp.view) === "week" ? "week" : "day";
  const court = venue.courts.find((c) => c.id === one(sp.court)) ?? venue.courts[0];
  const date = validDate(one(sp.date)) ?? today;
  const weekStart = startOfManilaWeek(manilaDateHourToUtc(date, 12));
  const step = view === "week" ? 7 : 1;

  let columns: GridColumn[];
  if (view === "day") {
    const ids = venue.courts.map((c) => c.id);
    const [weeks, bookings] = await Promise.all([
      getCourtWeeks(ids, weekStart),
      getCalendarBookings(ids, date, addDaysToDateString(date, 1)),
    ]);
    columns = venue.courts.map((c) => ({
      key: c.id,
      label: c.name,
      sublabel: c.is_active ? undefined : "Inactive",
      cells: buildColumnCells(weeks.get(c.id) ?? [], date, c.id, bookings),
    }));
  } else {
    const days = weekDates(weekStart);
    const [weeks, bookings] = await Promise.all([
      getCourtWeeks([court.id], weekStart),
      getCalendarBookings([court.id], weekStart, addDaysToDateString(weekStart, 7)),
    ]);
    const cells = weeks.get(court.id) ?? [];
    columns = days.map((d) => ({
      key: d,
      label: dateLabel(d, "EEE"),
      sublabel: `${dateLabel(d, "MMM d")}${d === today ? " · Today" : ""}`,
      cells: buildColumnCells(cells, d, court.id, bookings),
    }));
  }

  const counts = countBookings(columns);
  const now = new Date();
  const nowSlot = new Date(Math.floor(now.getTime() / 3_600_000) * 3_600_000).toISOString();
  const title =
    view === "day"
      ? `${dateLabel(date, "EEEE, MMM d")}${date === today ? " (today)" : ""}`
      : `Week of ${dateLabel(weekStart, "MMM d")} – ${dateLabel(addDaysToDateString(weekStart, 6), "MMM d")}`;

  return (
    <div className="space-y-4">
      <LiveBookings />
      <div>
        <h1 className="text-2xl font-bold">Calendar</h1>
        <p className="text-sm text-muted">
          Every booking with the player&apos;s name. Tap a booking to accept, cancel or record payment.
        </p>
      </div>

      <LinkTabs
        label="Calendar view"
        items={[
          { href: href({ venue: venue.id, date, view: "day" }), label: "Day · all courts", active: view === "day" },
          {
            href: href({ venue: venue.id, date, view: "week", court: court.id }),
            label: "Week · one court",
            active: view === "week",
          },
        ]}
      />

      <form method="get" action="/owner/calendar" className="flex flex-wrap items-end gap-3">
        {view === "week" && <input type="hidden" name="view" value="week" />}
        {venues.length > 1 && (
          <div className="min-w-48 flex-1 sm:flex-none">
            <Label htmlFor="cal-venue">Venue</Label>
            <Select id="cal-venue" name="venue" defaultValue={venue.id}>
              {venues
                .filter((v) => v.courts.length > 0)
                .map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
            </Select>
          </div>
        )}
        {venues.length === 1 && <input type="hidden" name="venue" value={venue.id} />}
        {view === "week" && (
          <div className="min-w-40 flex-1 sm:flex-none">
            <Label htmlFor="cal-court">Court</Label>
            <Select id="cal-court" name="court" defaultValue={court.id}>
              {venue.courts.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                  {c.is_active ? "" : " (inactive)"}
                </option>
              ))}
            </Select>
          </div>
        )}
        <div>
          <Label htmlFor="cal-date">Date</Label>
          <Input id="cal-date" name="date" type="date" defaultValue={date} className="w-auto" />
        </div>
        <button type="submit" className={buttonClasses({ variant: "secondary" })}>
          Show
        </button>
      </form>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">{title}</h2>
          <p className="text-sm text-muted">
            {venue.name}
            {view === "week" && ` · ${court.name}`} · {counts.confirmed} booked
            {counts.pending > 0 && <span className="font-semibold text-pending"> · {counts.pending} waiting for you</span>}
            {counts.openPlay > 0 && ` · ${counts.openPlay} Open Play`}
          </p>
        </div>
        <nav aria-label={view === "week" ? "Change week" : "Change day"} className="flex gap-2">
          <Link
            href={href({ venue: venue.id, date: addDaysToDateString(date, -step), view, court: court.id })}
            className={buttonClasses({ variant: "secondary" })}
          >
            ← {view === "week" ? "Previous week" : "Previous day"}
          </Link>
          {date !== today && (
            <Link href={href({ venue: venue.id, date: today, view, court: court.id })} className={buttonClasses({ variant: "ghost" })}>
              Today
            </Link>
          )}
          <Link
            href={href({ venue: venue.id, date: addDaysToDateString(date, step), view, court: court.id })}
            className={buttonClasses({ variant: "secondary" })}
          >
            {view === "week" ? "Next week" : "Next day"} →
          </Link>
        </nav>
      </div>

      <OwnerCalendarLegend />
      <OwnerCalendarGrid columns={columns} nowSlot={nowSlot} />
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
