/**
 * Turns admin_booking_stats rows (one per venue per week that had bookings)
 * into a venue × week table with zeros filled in. Pure, for the stats page
 * and tests.
 */

export interface StatRow {
  venue_id: string;
  venue_name: string;
  week_start: string;
  bookings: number;
  hours: number;
  cancelled: number;
  no_shows: number;
  paid_amount: number;
}

export interface WeekCell {
  bookings: number;
  hours: number;
  cancelled: number;
  noShows: number;
  paid: number;
}

export interface VenueStats {
  venueId: string;
  venueName: string;
  /** One cell per week, oldest first, aligned with StatsTable.weeks. */
  weeks: WeekCell[];
  total: WeekCell;
}

export interface StatsTable {
  /** Week start dates (Manila, Monday), oldest first. */
  weeks: string[];
  venues: VenueStats[];
  /** Totals across venues, per week. */
  weekTotals: WeekCell[];
  total: WeekCell;
}

const zero = (): WeekCell => ({ bookings: 0, hours: 0, cancelled: 0, noShows: 0, paid: 0 });

function add(into: WeekCell, c: WeekCell) {
  into.bookings += c.bookings;
  into.hours += c.hours;
  into.cancelled += c.cancelled;
  into.noShows += c.noShows;
  into.paid += c.paid;
}

/** `count` Monday dates ending with the week of `currentWeekStart`. */
export function weekStarts(currentWeekStart: string, count: number): string[] {
  const [y, m, d] = currentWeekStart.split("-").map(Number);
  const base = Date.UTC(y, m - 1, d);
  return Array.from({ length: count }, (_, i) =>
    new Date(base - (count - 1 - i) * 7 * 86_400_000).toISOString().slice(0, 10),
  );
}

/**
 * Venues are listed busiest first (bookings over the whole range, then name).
 * `venues` adds venues with no bookings so they show as zeros; rows for weeks
 * outside `weeks` are ignored.
 */
export function buildStatsTable(
  rows: StatRow[],
  weeks: string[],
  venues: Array<{ id: string; name: string }> = [],
): StatsTable {
  const index = new Map(weeks.map((w, i) => [w, i]));
  const byVenue = new Map<string, VenueStats>();
  const ensure = (id: string, name: string) => {
    let v = byVenue.get(id);
    if (!v) {
      v = { venueId: id, venueName: name, weeks: weeks.map(zero), total: zero() };
      byVenue.set(id, v);
    }
    return v;
  };

  for (const v of venues) ensure(v.id, v.name);
  for (const r of rows) {
    const i = index.get(r.week_start);
    if (i === undefined) continue;
    const cell: WeekCell = {
      bookings: Number(r.bookings),
      hours: Number(r.hours),
      cancelled: Number(r.cancelled),
      noShows: Number(r.no_shows),
      paid: Number(r.paid_amount),
    };
    const v = ensure(r.venue_id, r.venue_name);
    add(v.weeks[i], cell);
    add(v.total, cell);
  }

  const list = [...byVenue.values()].sort(
    (a, b) => b.total.bookings - a.total.bookings || a.venueName.localeCompare(b.venueName),
  );
  const weekTotals = weeks.map(zero);
  const total = zero();
  for (const v of list) {
    v.weeks.forEach((c, i) => add(weekTotals[i], c));
    add(total, v.total);
  }
  return { weeks, venues: list, weekTotals, total };
}
