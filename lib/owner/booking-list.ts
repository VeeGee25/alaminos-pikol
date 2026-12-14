/** Search, filters and paging for the owner's Bookings page. */
import type { OwnerListItem } from "../bookings/queries";
import { addDaysToDateString, manilaDateString, startOfManilaWeek, manilaDateHourToUtc } from "../time";

export const PAGE_SIZE = 20;

export const DATE_FILTERS = [
  { id: "all", label: "All dates" },
  { id: "today", label: "Today" },
  { id: "week", label: "This week" },
  { id: "month", label: "This month" },
  { id: "last_month", label: "Last month" },
] as const;

export type DateFilter = (typeof DATE_FILTERS)[number]["id"];

export function parseDateFilter(value: unknown): DateFilter {
  return DATE_FILTERS.find((f) => f.id === value)?.id ?? "all";
}

function inDates(startsAt: string, filter: DateFilter, today: string): boolean {
  if (filter === "all") return true;
  const day = manilaDateString(startsAt);
  if (filter === "today") return day === today;
  if (filter === "month") return day.slice(0, 7) === today.slice(0, 7);
  if (filter === "last_month") return day.slice(0, 7) === addDaysToDateString(`${today.slice(0, 7)}-01`, -1).slice(0, 7);
  const monday = startOfManilaWeek(manilaDateHourToUtc(today, 12));
  return day >= monday && day < addDaysToDateString(monday, 7);
}

export function filterBookings(
  items: OwnerListItem[],
  { q, date, court, today }: { q: string; date: DateFilter; court: string; today: string },
): OwnerListItem[] {
  const needle = q.trim().toLowerCase();
  return items.filter((item) => {
    const row = item.source === "app" ? item.booking : item.reservation;
    if (court && row.court_id !== court) return false;
    if (!inDates(item.starts_at, date, today)) return false;
    if (!needle) return true;
    const name = item.source === "app" ? (item.booking.player?.full_name ?? "Player") : item.reservation.name;
    return [name, row.court.name, row.court.venue.name, item.id].some((v) => v.toLowerCase().includes(needle));
  });
}

/** One page of items; an out-of-range page number is pulled back into range. */
export function paginate<T>(items: T[], page: number, size = PAGE_SIZE) {
  const pages = Math.max(1, Math.ceil(items.length / size));
  const current = Math.min(Math.max(1, Math.floor(page) || 1), pages);
  const start = (current - 1) * size;
  return {
    items: items.slice(start, start + size),
    page: current,
    pages,
    from: items.length ? start + 1 : 0,
    to: Math.min(start + size, items.length),
    total: items.length,
  };
}
