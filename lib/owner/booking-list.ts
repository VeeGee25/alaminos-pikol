/** Search, filters and paging for the owner's Bookings page. */
import type { OwnerListItem } from "../bookings/queries";
import { bookingName, effectiveStatus } from "../bookings/status";
import { addDaysToDateString, manilaDateString, startOfManilaWeek, manilaDateHourToUtc } from "../time";

export const PAGE_SIZE = 20;

export const DATE_FILTERS = [
  { id: "all", label: "All dates" },
  { id: "today", label: "Today" },
  { id: "tomorrow", label: "Tomorrow" },
  { id: "week", label: "This week" },
  { id: "month", label: "This month" },
  { id: "last_month", label: "Last month" },
] as const;

export type DateFilter = (typeof DATE_FILTERS)[number]["id"];

export function parseDateFilter(value: unknown): DateFilter {
  return DATE_FILTERS.find((f) => f.id === value)?.id ?? "all";
}

/** The choices that can match anything on a tab: nothing upcoming was last month. */
export function dateFiltersFor(tab: string) {
  const never: DateFilter[] = tab === "upcoming" ? ["last_month"] : tab === "past" ? ["tomorrow"] : [];
  return DATE_FILTERS.filter((f) => !never.includes(f.id));
}

/** A confirmed app booking whose money the owner hasn't recorded yet. */
export function needsPayment(item: OwnerListItem, now: Date): boolean {
  if (item.source !== "app") return false;
  const b = item.booking;
  const status = effectiveStatus(b.status, b.respond_by, now);
  if (status !== "accepted" && status !== "auto_accepted") return false;
  if (b.payment_status === "proof_submitted") return true;
  return b.payment_status === "unpaid" && !b.is_no_show && Number(b.total_amount) > 0 && new Date(b.ends_at) <= now;
}

function inDates(startsAt: string, filter: DateFilter, today: string): boolean {
  if (filter === "all") return true;
  const day = manilaDateString(startsAt);
  if (filter === "today") return day === today;
  if (filter === "tomorrow") return day === addDaysToDateString(today, 1);
  if (filter === "month") return day.slice(0, 7) === today.slice(0, 7);
  if (filter === "last_month") return day.slice(0, 7) === addDaysToDateString(`${today.slice(0, 7)}-01`, -1).slice(0, 7);
  const monday = startOfManilaWeek(manilaDateHourToUtc(today, 12));
  return day >= monday && day < addDaysToDateString(monday, 7);
}

export function filterBookings(
  items: OwnerListItem[],
  { q, date, court, today, due = false }: { q: string; date: DateFilter; court: string; today: string; due?: boolean },
): OwnerListItem[] {
  const needle = q.trim().toLowerCase();
  const now = new Date();
  return items.filter((item) => {
    if (due && !needsPayment(item, now)) return false;
    const row = item.source === "app" ? item.booking : item.reservation;
    if (court && row.court_id !== court) return false;
    if (!inDates(item.starts_at, date, today)) return false;
    if (!needle) return true;
    const names =
      item.source === "app"
        ? [bookingName(item.booking), item.booking.player?.full_name ?? ""]
        : [item.reservation.name];
    return [...names, row.court.name, row.court.venue.name, item.id].some((v) => v.toLowerCase().includes(needle));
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
