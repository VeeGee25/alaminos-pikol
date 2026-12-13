/**
 * /search query parameters: parsing with safe defaults, and building links.
 *   ?date=YYYY-MM-DD&start=18&hours=2&setting=indoor&lights=1&max=600&venue=<uuid>&sort=price|price_desc|rating|venue
 * Defaults: today (Manila) at the next whole hour, for 1 hour.
 */
import { addDaysToDateString, manilaDateString, manilaHour } from "./time";

export type Setting = "any" | "indoor" | "outdoor";
export type SortKey = "price" | "price_desc" | "rating" | "venue";

export interface SearchParams {
  date: string;
  start: number;
  hours: number;
  setting: Setting;
  lights: boolean;
  max: number | null;
  venue: string | null;
  sort: SortKey;
}

export const MAX_SEARCH_HOURS = 12;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Raw = Record<string, string | string[] | undefined>;

function one(raw: Raw, key: string): string | undefined {
  const v = raw[key];
  return Array.isArray(v) ? v[0] : v;
}

function int(value: string | undefined, min: number, max: number): number | null {
  if (value === undefined || !/^\d+$/.test(value)) return null;
  const n = Number(value);
  return n >= min && n <= max ? n : null;
}

/** Today at the next whole hour (Manila); after 11 PM that's tomorrow at midnight. */
export function defaultStart(now: Date): { date: string; start: number } {
  const next = manilaHour(now) + 1;
  const today = manilaDateString(now);
  return next >= 24 ? { date: addDaysToDateString(today, 1), start: 0 } : { date: today, start: next };
}

export function parseSearchParams(raw: Raw, now: Date): SearchParams {
  const fallback = defaultStart(now);
  const dateRaw = one(raw, "date");
  const date = dateRaw && DATE_RE.test(dateRaw) && !Number.isNaN(Date.parse(dateRaw)) ? dateRaw : fallback.date;
  const start = int(one(raw, "start"), 0, 23) ?? (date === fallback.date ? fallback.start : 18);
  const hours = int(one(raw, "hours"), 1, MAX_SEARCH_HOURS) ?? 1;
  const settingRaw = one(raw, "setting");
  const setting: Setting = settingRaw === "indoor" || settingRaw === "outdoor" ? settingRaw : "any";
  const lights = one(raw, "lights") === "1" || one(raw, "lights") === "on";
  const max = int(one(raw, "max"), 1, 1_000_000);
  const venueRaw = one(raw, "venue");
  const venue = venueRaw && UUID_RE.test(venueRaw) ? venueRaw : null;
  const sortRaw = one(raw, "sort");
  const sort: SortKey = sortRaw === "price_desc" || sortRaw === "rating" || sortRaw === "venue" ? sortRaw : "price";
  return { date, start, hours, setting, lights, max, venue, sort };
}

/** Query string for a search (omits defaults that don't matter). */
export function searchHref(p: SearchParams): string {
  const q = new URLSearchParams({ date: p.date, start: String(p.start), hours: String(p.hours) });
  if (p.setting !== "any") q.set("setting", p.setting);
  if (p.lights) q.set("lights", "1");
  if (p.max !== null) q.set("max", String(p.max));
  if (p.venue) q.set("venue", p.venue);
  if (p.sort !== "price") q.set("sort", p.sort);
  return `/search?${q.toString()}`;
}

export interface SortableResult {
  total: number;
  avg_rating?: number | null;
  review_count?: number | null;
  venue_name: string;
  court_name: string;
}

export function sortResults<T extends SortableResult>(rows: T[], sort: SortKey): T[] {
  const byName = (a: T, b: T) => a.venue_name.localeCompare(b.venue_name) || a.court_name.localeCompare(b.court_name);
  const copy = [...rows];
  if (sort === "venue") return copy.sort(byName);
  if (sort === "price_desc") return copy.sort((a, b) => b.total - a.total || byName(a, b));
  if (sort === "rating") {
    // Highest rated first; unrated venues last; then cheapest.
    const r = (x: T) => (x.avg_rating === null || x.avg_rating === undefined ? -1 : Number(x.avg_rating));
    return copy.sort((a, b) => r(b) - r(a) || (b.review_count ?? 0) - (a.review_count ?? 0) || a.total - b.total || byName(a, b));
  }
  return copy.sort((a, b) => a.total - b.total || byName(a, b));
}

export interface VenueGroup<T> {
  venueId: string;
  courts: T[];
}

/**
 * Group sorted results by venue. Venues keep the order of their first court
 * in the list (so "lowest price" puts the venue with the cheapest court
 * first), and courts keep their sorted order inside each venue.
 */
export function groupByVenue<T extends { venue_id: string }>(rows: T[]): VenueGroup<T>[] {
  const groups = new Map<string, T[]>();
  for (const r of rows) {
    const list = groups.get(r.venue_id);
    if (list) list.push(r);
    else groups.set(r.venue_id, [r]);
  }
  return [...groups].map(([venueId, courts]) => ({ venueId, courts }));
}
