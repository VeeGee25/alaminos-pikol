import { Icon } from "@/components/layout/Icon";
import { HeroDateInput } from "./HeroDateInput";
import { HeroDropdown } from "./HeroDropdown";
import { Button } from "@/components/ui/Button";

/** "6:00 PM" style label for a whole hour (0–23). */
function hour12(hour: number) {
  const h = hour % 12 === 0 ? 12 : hour % 12;
  return `${h}:00 ${hour < 12 ? "AM" : "PM"}`;
}

const HOURS = Array.from({ length: 24 }, (_, h) => h);
const DURATIONS = [1, 2, 3, 4, 5, 6];

const TIME_OPTIONS = HOURS.map((h) => ({ value: String(h), label: hour12(h) }));
const DURATION_OPTIONS = DURATIONS.map((n) => ({ value: String(n), label: `${n} ${n === 1 ? "hour" : "hours"}` }));

const field =
  "group relative flex items-center gap-3 rounded-xl bg-background px-5 py-2.5 ring-1 ring-inset ring-border/70 transition focus-within:ring-2 focus-within:ring-primary hover:ring-primary/50 sm:flex-1";
const control =
  "block w-full min-w-0 appearance-none border-0 bg-transparent p-0 text-[15px] font-semibold leading-6 text-text outline-none focus:outline-none focus:ring-0";
const label = "block text-[11px] font-bold uppercase tracking-wider text-muted";

/**
 * Home search: date + start hour + duration. Submits as a plain GET to /search
 * (?date=YYYY-MM-DD&start=18&hours=1); see lib/search.ts.
 */
export function HeroSearch() {
  return (
    <form
      action="/search"
      method="get"
      aria-label="Find a court"
      className="flex flex-col gap-2 rounded-2xl bg-surface/95 p-2.5 backdrop-blur shadow-xl shadow-black/20 sm:flex-row sm:items-stretch sm:p-2"
    >
      <label htmlFor="search-date" className={field}>
        <Icon name="calendar" className="h-6 w-6 shrink-0 text-primary" />
        <span className="min-w-0 flex-1">
          <span className={label}>Date</span>
          <HeroDateInput className={`${control} relative [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:inset-0 [&::-webkit-calendar-picker-indicator]:h-full [&::-webkit-calendar-picker-indicator]:w-full [&::-webkit-calendar-picker-indicator]:cursor-pointer [&::-webkit-calendar-picker-indicator]:opacity-0`} />
        </span>
      </label>
      <HeroDropdown
        name="start"
        label="Time"
        icon="clock"
        defaultValue="18"
        options={TIME_OPTIONS}
        twoColumn
        className="sm:flex-1"
      />
      <HeroDropdown
        name="hours"
        label="Duration"
        icon="hourglass"
        defaultValue="1"
        options={DURATION_OPTIONS}
        className="sm:flex-1"
      />
      <Button type="submit" className="whitespace-nowrap sm:mx-1 sm:self-center">
        <Icon name="search" className="h-5 w-5" />
        Find Courts
      </Button>
    </form>
  );
}
