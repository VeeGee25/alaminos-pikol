/**
 * Court schedule helpers: opening hours and time-of-day rates.
 *
 * Storage model (DB): one row per weekday, whole hours, start 0–23, end 1–24.
 * Overnight opening (Fri 18:00 → Sat 02:00) is stored as Fri 18–24 + Sat 0–2.
 *
 * Editor model (UI): per weekday a list of ranges where `end` may exceed 24 to
 * mean "next day" (Fri {18, 26} = 18:00 → 02:00 Saturday). Rates stay within a
 * day (an owner adds a separate 00:00–06:00 rule for after midnight).
 *
 * Weekdays are 0–6 with 0 = Sunday (Postgres `dow`). Display order starts Monday.
 */

export const WEEKDAY_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;
export const WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
export const WEEKDAY_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;
export const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];

export interface StoredRange {
  weekday: number;
  start: number;
  end: number;
}

export interface StoredRate extends StoredRange {
  rate: number;
  label: string | null;
}

/** Editor range; `end` > 24 means it ends the next day. */
export interface UiRange {
  start: number;
  end: number;
}

/** Index = weekday (0 = Sunday). */
export type WeekHours = UiRange[][];

export interface RateRule {
  /** Client-side key only. */
  key: string;
  days: number[];
  start: number;
  end: number;
  rate: number;
  label: string;
}

export interface HourCell {
  open: boolean;
  rate: number | null;
}

// ---------------------------------------------------------------------------
// Labels
// ---------------------------------------------------------------------------

/** 0 → "12 AM", 13 → "1 PM", 24 → "12 AM". */
export function hour12(hour: number): string {
  const h = ((hour % 24) + 24) % 24;
  const n = h % 12 === 0 ? 12 : h % 12;
  return `${n} ${h < 12 ? "AM" : "PM"}`;
}

/** "6 AM–5 PM", with "(next day)" when the range crosses midnight. */
export function rangeLabel(start: number, end: number): string {
  if (start === 0 && end === 24) return "Open 24 hours";
  return `${hour12(start)}–${hour12(end)}${end > 24 ? " (next day)" : ""}`;
}

/** "Every day", "Mon–Fri", "Sat–Sun" or "Mon, Wed, Fri". */
export function daysLabel(days: number[]): string {
  const set = new Set(days);
  if (set.size === 7) return "Every day";
  if (set.size === 0) return "No days";
  const ordered = WEEKDAY_ORDER.filter((d) => set.has(d));
  const key = ordered.join(",");
  if (key === "1,2,3,4,5") return "Mon–Fri";
  if (key === "6,0") return "Sat–Sun";
  if (key === "1,2,3,4,5,6") return "Mon–Sat";
  return ordered.map((d) => WEEKDAY_SHORT[d]).join(", ");
}

export function peso(amount: number): string {
  return `₱${Number(amount).toLocaleString("en-PH", { maximumFractionDigits: 2 })}`;
}

// ---------------------------------------------------------------------------
// Hours: editor ⇄ storage
// ---------------------------------------------------------------------------

export function emptyWeek(): WeekHours {
  return Array.from({ length: 7 }, () => []);
}

/** Split overnight editor ranges at midnight into stored rows. */
export function toStoredHours(week: WeekHours): StoredRange[] {
  const out: StoredRange[] = [];
  week.forEach((ranges, weekday) => {
    for (const r of ranges) {
      if (r.end <= 24) {
        out.push({ weekday, start: r.start, end: r.end });
      } else {
        out.push({ weekday, start: r.start, end: 24 });
        out.push({ weekday: (weekday + 1) % 7, start: 0, end: r.end - 24 });
      }
    }
  });
  return sortRanges(out);
}

/** Rebuild editor ranges, joining "…–24" with the next day's "0–…" into one overnight range. */
export function fromStoredHours(stored: StoredRange[]): WeekHours {
  const byDay = emptyWeek().map(() => [] as UiRange[]);
  for (const r of mergeTouching(stored)) byDay[r.weekday].push({ start: r.start, end: r.end });
  byDay.forEach((ranges) => ranges.sort((a, b) => a.start - b.start));

  const consumed = new Set<string>();
  const week = emptyWeek();
  for (let d = 0; d < 7; d++) {
    for (const r of byDay[d]) {
      if (consumed.has(`${d}:${r.start}`)) continue;
      const next = (d + 1) % 7;
      const carry =
        r.end === 24 && r.start > 0
          ? byDay[next].find((n) => n.start === 0 && n.end < 24 && !consumed.has(`${next}:0`))
          : undefined;
      if (carry) {
        consumed.add(`${next}:0`);
        week[d].push({ start: r.start, end: 24 + carry.end });
      } else {
        week[d].push({ ...r });
      }
    }
  }
  // Ranges consumed by a previous day's overnight range must not reappear.
  return week.map((ranges, d) => ranges.filter((r) => !(r.start === 0 && consumed.has(`${d}:0`) && r.end < 24)));
}

function sortRanges<T extends StoredRange>(ranges: T[]): T[] {
  return [...ranges].sort((a, b) => a.weekday - b.weekday || a.start - b.start);
}

/** Merge ranges that touch on the same day (06–12 + 12–18 → 06–18). */
export function mergeTouching(ranges: StoredRange[]): StoredRange[] {
  const out: StoredRange[] = [];
  for (const r of sortRanges(ranges)) {
    const last = out[out.length - 1];
    if (last && last.weekday === r.weekday && r.start <= last.end) {
      last.end = Math.max(last.end, r.end);
    } else {
      out.push({ ...r });
    }
  }
  return out;
}

/** Weekdays (0–6) where two stored ranges overlap. */
export function overlappingDays(ranges: StoredRange[]): number[] {
  const days = new Set<number>();
  const sorted = sortRanges(ranges);
  for (let i = 1; i < sorted.length; i++) {
    const a = sorted[i - 1];
    const b = sorted[i];
    if (a.weekday === b.weekday && b.start < a.end) days.add(a.weekday);
  }
  return [...days];
}

/** Human-readable problems with an hours editor state (empty = valid). */
export function validateWeek(week: WeekHours): string[] {
  const errors: string[] = [];
  week.forEach((ranges, d) => {
    for (const r of ranges) {
      if (!Number.isInteger(r.start) || !Number.isInteger(r.end) || r.start < 0 || r.start > 23) {
        errors.push(`${WEEKDAY_LONG[d]}: choose a valid opening time.`);
      } else if (r.end <= r.start) {
        errors.push(`${WEEKDAY_LONG[d]}: closing time must be after opening time.`);
      } else if (r.end - r.start > 24 || r.end > 47) {
        errors.push(`${WEEKDAY_LONG[d]}: a range can be at most 24 hours.`);
      }
    }
  });
  if (errors.length === 0) {
    for (const d of overlappingDays(toStoredHours(week))) {
      errors.push(`${WEEKDAY_LONG[d]}: opening hours overlap (check the previous day's late-night hours too).`);
    }
  }
  return errors;
}

// ---------------------------------------------------------------------------
// Rates: rules ⇄ storage
// ---------------------------------------------------------------------------

let keySeq = 0;
export function newRuleKey(): string {
  keySeq += 1;
  return `rule-${keySeq}-${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Expand UI rules (several days each) into stored rows, one per weekday. A rule
 * ending past midnight (`end` > 24) is split: Fri 18–26 → Fri 18–24 + Sat 0–2.
 */
export function expandRates(rules: RateRule[]): StoredRate[] {
  const out: StoredRate[] = [];
  for (const rule of rules) {
    const label = rule.label.trim() ? rule.label.trim() : null;
    for (const weekday of rule.days) {
      if (rule.end <= 24) {
        out.push({ weekday, start: rule.start, end: rule.end, rate: rule.rate, label });
      } else {
        out.push({ weekday, start: rule.start, end: 24, rate: rule.rate, label });
        out.push({ weekday: (weekday + 1) % 7, start: 0, end: rule.end - 24, rate: rule.rate, label });
      }
    }
  }
  return sortRanges(out);
}

/**
 * Group stored rows with the same time range, rate and label into UI rules.
 * A "…–24" row followed by the next day's "0–…" row with the same rate and
 * label is rejoined into one overnight rule.
 */
export function groupRates(stored: StoredRate[]): RateRule[] {
  const rows = sortRanges(stored);
  const sameRate = (a: StoredRate, b: StoredRate) => Number(a.rate) === Number(b.rate) && (a.label ?? "") === (b.label ?? "");
  const consumed = new Set<StoredRate>();
  const endOf = new Map<StoredRate, number>();
  // Pair the late-night rows first: the next day's "0–…" row may sort before them.
  for (const r of rows) {
    if (r.end !== 24 || r.start === 0) continue;
    const next = (r.weekday + 1) % 7;
    const carry = rows.find((n) => n.weekday === next && n.start === 0 && n.end < 24 && !consumed.has(n) && sameRate(r, n));
    if (carry) {
      consumed.add(carry);
      endOf.set(r, 24 + carry.end);
    }
  }
  const joined: StoredRate[] = rows.filter((r) => !consumed.has(r)).map((r) => ({ ...r, end: endOf.get(r) ?? r.end }));
  const groups = new Map<string, RateRule>();
  for (const r of joined) {
    const k = `${r.start}|${r.end}|${Number(r.rate)}|${r.label ?? ""}`;
    const g = groups.get(k);
    if (g) g.days.push(r.weekday);
    else
      groups.set(k, {
        key: newRuleKey(),
        days: [r.weekday],
        start: r.start,
        end: r.end,
        rate: Number(r.rate),
        label: r.label ?? "",
      });
  }
  return [...groups.values()].sort((a, b) => a.start - b.start || Math.min(...a.days) - Math.min(...b.days));
}

export function validateRules(rules: RateRule[]): string[] {
  const errors: string[] = [];
  rules.forEach((r, i) => {
    const n = `Rate ${i + 1}`;
    if (r.days.length === 0) errors.push(`${n}: pick at least one day.`);
    if (!(r.end > r.start) || r.start < 0 || r.start > 23 || r.end - r.start > 24 || r.end > 47)
      errors.push(`${n}: end time must be after start time (up to 24 hours, it may run past midnight).`);
    if (!(r.rate > 0) || r.rate >= 100000) errors.push(`${n}: enter an hourly rate above ₱0.`);
    if (r.label.length > 40) errors.push(`${n}: label is too long.`);
  });
  if (errors.length === 0) {
    for (const d of overlappingDays(expandRates(rules))) {
      errors.push(`${WEEKDAY_LONG[d]}: two rates cover the same hour.`);
    }
  }
  return errors;
}

// ---------------------------------------------------------------------------
// Pricing coverage
// ---------------------------------------------------------------------------

/** 7 × 24 grid: is each hour open, and what does it cost? */
export function weekGrid(hours: StoredRange[], rates: StoredRate[]): HourCell[][] {
  const grid: HourCell[][] = Array.from({ length: 7 }, () =>
    Array.from({ length: 24 }, () => ({ open: false, rate: null as number | null })),
  );
  for (const h of hours) for (let i = h.start; i < h.end; i++) grid[h.weekday][i].open = true;
  for (const r of rates) for (let i = r.start; i < r.end; i++) grid[r.weekday][i].rate = Number(r.rate);
  return grid;
}

/** Open hours that no rate covers (mirrors the DB's court_pricing_gaps). */
export function pricingGaps(hours: StoredRange[], rates: StoredRate[]): Array<{ weekday: number; hour: number }> {
  const grid = weekGrid(hours, rates);
  const gaps: Array<{ weekday: number; hour: number }> = [];
  grid.forEach((cells, weekday) =>
    cells.forEach((c, hour) => {
      if (c.open && c.rate === null) gaps.push({ weekday, hour });
    }),
  );
  return gaps;
}

/** Collapse gap hours into readable ranges: "Mon 10 PM–12 AM". */
export function describeGaps(gaps: Array<{ weekday: number; hour: number }>): string[] {
  const out: string[] = [];
  let cur: { weekday: number; start: number; end: number } | null = null;
  for (const g of [...gaps].sort((a, b) => a.weekday - b.weekday || a.hour - b.hour)) {
    if (cur && cur.weekday === g.weekday && cur.end === g.hour) cur.end += 1;
    else {
      if (cur) out.push(`${WEEKDAY_SHORT[cur.weekday]} ${rangeLabel(cur.start, cur.end)}`);
      cur = { weekday: g.weekday, start: g.hour, end: g.hour + 1 };
    }
  }
  if (cur) out.push(`${WEEKDAY_SHORT[cur.weekday]} ${rangeLabel(cur.start, cur.end)}`);
  return out;
}

// ---------------------------------------------------------------------------
// Public summaries
// ---------------------------------------------------------------------------

/** Per-day opening summary for public pages, in Monday-first order. */
export function hoursSummary(stored: StoredRange[]): Array<{ weekday: number; label: string }> {
  const week = fromStoredHours(stored);
  return WEEKDAY_ORDER.map((d) => {
    const ranges = week[d];
    if (ranges.length === 0) return { weekday: d, label: "Closed" };
    if (ranges.length === 1 && ranges[0].start === 0 && ranges[0].end === 24) return { weekday: d, label: "Open 24 hours" };
    return { weekday: d, label: ranges.map((r) => rangeLabel(r.start, r.end)).join(", ") };
  });
}

/** Consecutive days (Monday first) with the same hours, e.g. "Mon–Fri · 6 AM–10 PM". */
export function groupedHours(hours: StoredRange[]): Array<{ days: string; label: string }> {
  const rows = hoursSummary(hours);
  const groups: Array<{ first: number; last: number; label: string }> = [];
  for (const r of rows) {
    const g = groups[groups.length - 1];
    if (g && g.label === r.label) g.last = r.weekday;
    else groups.push({ first: r.weekday, last: r.weekday, label: r.label });
  }
  if (groups.length === 1) return [{ days: "Every day", label: groups[0].label }];
  return groups.map((g) => ({
    days:
      g.first === g.last
        ? WEEKDAY_LONG[g.first]
        : `${WEEKDAY_SHORT[g.first]}–${WEEKDAY_SHORT[g.last]}`,
    label: g.label,
  }));
}

/** Rate legend lines, e.g. "Every day · 6 AM–5 PM · ₱200/hr". */
export function rateLegend(stored: StoredRate[]): Array<{ days: string; range: string; rate: string; label: string | null }> {
  return groupRates(stored).map((r) => ({
    days: daysLabel(r.days),
    range: rangeLabel(r.start, r.end),
    rate: `${peso(r.rate)}/hr`,
    label: r.label || null,
  }));
}

/** True when every day is open 00:00–24:00. */
export function isOpen24x7(stored: StoredRange[]): boolean {
  const grid = weekGrid(stored, []);
  return grid.every((cells) => cells.every((c) => c.open));
}

// ---------------------------------------------------------------------------
// Venue-wide schedule
// ---------------------------------------------------------------------------

interface CourtScheduleLike {
  is_active: boolean;
  bookable_until: string | null;
  hours: StoredRange[];
  rates: StoredRate[];
}

function scheduleKey(c: Pick<CourtScheduleLike, "hours" | "rates">): string {
  const byTime = (a: StoredRange, b: StoredRange) => a.weekday - b.weekday || a.start - b.start;
  return JSON.stringify([
    [...c.hours].sort(byTime).map((h) => [h.weekday, h.start, h.end]),
    [...c.rates].sort(byTime).map((r) => [r.weekday, r.start, r.end, Number(r.rate), r.label ?? null]),
  ]);
}

export interface VenueSchedule {
  hours: StoredRange[];
  rates: StoredRate[];
  /** The latest booking window among the courts. */
  bookableUntil: string | null;
  /** Some courts have different hours/rates than the venue schedule. */
  scheduleMixed: boolean;
  /** The courts have different booking windows. */
  windowMixed: boolean;
}

/**
 * Hours and rates are set once per venue and stored on every court. The
 * venue's schedule is its first court with hours (an active one first), the
 * same court a new court copies from.
 */
export function venueSchedule(courts: CourtScheduleLike[]): VenueSchedule {
  const source =
    courts.find((c) => c.is_active && c.hours.length > 0) ?? courts.find((c) => c.hours.length > 0) ?? courts[0];
  const key = source ? scheduleKey(source) : "";
  const windows = new Set(courts.map((c) => c.bookable_until));
  return {
    hours: source?.hours ?? [],
    rates: source?.rates ?? [],
    bookableUntil: courts.reduce<string | null>(
      (max, c) => (c.bookable_until && (!max || c.bookable_until > max) ? c.bookable_until : max),
      null,
    ),
    scheduleMixed: courts.some((c) => scheduleKey(c) !== key),
    windowMixed: windows.size > 1,
  };
}
