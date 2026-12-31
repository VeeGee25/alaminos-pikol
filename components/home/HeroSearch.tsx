"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { Icon, type IconName } from "@/components/layout/Icon";
import { Button } from "@/components/ui/Button";
import { hoursLabel } from "@/lib/bookings/status";
import { hour12 } from "@/lib/schedule";
import { defaultStart, MAX_SEARCH_HOURS } from "@/lib/search";
import { manilaDateString } from "@/lib/time";

const HOURS = Array.from({ length: 24 }, (_, h) => h);
const DURATIONS = Array.from({ length: MAX_SEARCH_HOURS }, (_, i) => i + 1);

const control =
  "block w-full min-w-0 appearance-none border-0 bg-transparent p-0 text-base font-semibold leading-6 text-text outline-none focus:outline-none focus:ring-0";

/** One boxed field: icon, small label and the native control. */
function SearchField({ id, label, icon, children, className = "" }: { id: string; label: string; icon: IconName; children: ReactNode; className?: string }) {
  return (
    <label
      htmlFor={id}
      className={`relative flex min-w-0 items-center gap-2 rounded-xl bg-background px-3 py-2 ring-1 ring-inset ring-border/70 transition focus-within:ring-2 focus-within:ring-primary hover:ring-primary/50 sm:flex-1 sm:gap-3 sm:px-4 ${className}`}
    >
      <Icon name={icon} className="h-5 w-5 shrink-0 text-primary sm:h-6 sm:w-6" />
      <span className="min-w-0 flex-1">
        <span className="block text-xs font-bold uppercase tracking-wider text-muted">{label}</span>
        {children}
      </span>
    </label>
  );
}

/**
 * Home search: date + start hour + duration. Submits as a plain GET to /search
 * (?date=YYYY-MM-DD&start=18&hours=1); see lib/search.ts.
 */
export function HeroSearch() {
  const date = useRef<HTMLInputElement>(null);
  const start = useRef<HTMLSelectElement>(null);

  // The home page is prerendered, where "now" would go stale: start the form at
  // the next whole hour (Manila) once it is in the browser.
  useEffect(() => {
    const now = new Date();
    const next = defaultStart(now);
    if (!date.current || !start.current) return;
    date.current.min = manilaDateString(now);
    // Leave values the browser restored (back button) alone.
    if (date.current.value) return;
    date.current.value = next.date;
    start.current.value = String(next.start);
  }, []);

  return (
    <form
      action="/search"
      method="get"
      aria-label="Find a court"
      className="grid grid-cols-2 gap-2 rounded-2xl bg-surface/95 p-2 shadow-xl shadow-black/20 backdrop-blur sm:flex sm:items-stretch"
    >
      <SearchField id="search-date" label="Date" icon="calendar" className="col-span-2">
        <input
          ref={date}
          id="search-date"
          name="date"
          type="date"
          required
          className={`${control} relative [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:inset-0 [&::-webkit-calendar-picker-indicator]:h-full [&::-webkit-calendar-picker-indicator]:w-full [&::-webkit-calendar-picker-indicator]:cursor-pointer [&::-webkit-calendar-picker-indicator]:opacity-0`}
        />
      </SearchField>
      <SearchField id="search-start" label="Time" icon="clock">
        <select ref={start} id="search-start" name="start" defaultValue="18" className={`${control} cursor-pointer`}>
          {HOURS.map((h) => (
            <option key={h} value={h}>
              {hour12(h)}
            </option>
          ))}
        </select>
      </SearchField>
      <SearchField id="search-hours" label="Duration" icon="hourglass">
        <select id="search-hours" name="hours" defaultValue="1" className={`${control} cursor-pointer`}>
          {DURATIONS.map((n) => (
            <option key={n} value={n}>
              {hoursLabel(n)}
            </option>
          ))}
        </select>
      </SearchField>
      <Button type="submit" className="col-span-2 whitespace-nowrap sm:mx-1 sm:self-center">
        <Icon name="search" className="h-5 w-5" />
        Find a court
      </Button>
    </form>
  );
}
