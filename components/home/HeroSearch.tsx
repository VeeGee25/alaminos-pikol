"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Icon, type IconName } from "@/components/layout/Icon";
import { Button } from "@/components/ui/Button";
import { hoursLabel } from "@/lib/bookings/status";
import { hour12 } from "@/lib/schedule";
import { defaultStart, MAX_SEARCH_HOURS } from "@/lib/search";
import { manilaDateString } from "@/lib/time";

const HOURS = Array.from({ length: 24 }, (_, h) => h);
const DURATIONS = Array.from({ length: MAX_SEARCH_HOURS }, (_, i) => i + 1);

const control =
  "block h-14 w-full min-w-0 appearance-none border-0 bg-transparent pb-1.5 pl-10 pr-2 pt-5 text-base font-semibold text-text outline-none focus:outline-none focus:ring-0 sm:pl-14";

/** One boxed field: icon, small label and the native control. */
function SearchField({ id, label, icon, children, className = "" }: { id: string; label: string; icon: IconName; children: ReactNode; className?: string }) {
  return (
    <label
      htmlFor={id}
      className={`relative block min-w-0 rounded-xl bg-background ring-1 ring-inset ring-border/70 transition focus-within:ring-2 focus-within:ring-primary hover:ring-primary/50 sm:flex-1 ${className}`}
    >
      {children}
      {/* Painted over the control, which fills the box and takes every tap. */}
      <Icon name={icon} className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-primary sm:left-4 sm:h-6 sm:w-6" />
      <span className="pointer-events-none absolute left-10 top-2 text-xs font-bold uppercase tracking-wider text-muted sm:left-14">{label}</span>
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
  // Hours before this have passed on the chosen date.
  const [firstHour, setFirstHour] = useState(0);

  const limitHours = () => {
    const now = new Date();
    const next = defaultStart(now);
    if (date.current) date.current.min = manilaDateString(now);
    const first = date.current?.value === next.date ? next.start : 0;
    setFirstHour(first);
    if (start.current && Number(start.current.value) < first) start.current.value = String(first);
  };

  // The home page is prerendered, where "now" would go stale: start the form at
  // the next whole hour (Manila) once it is in the browser.
  useEffect(() => {
    const now = new Date();
    const next = defaultStart(now);
    if (!date.current || !start.current) return;
    // Leave values the browser restored (back button) alone.
    if (!date.current.value) {
      date.current.value = next.date;
      start.current.value = String(next.start);
    }
    limitHours();
    // A tab left open: drop hours that have passed since.
    window.addEventListener("focus", limitHours);
    document.addEventListener("visibilitychange", limitHours);
    return () => {
      window.removeEventListener("focus", limitHours);
      document.removeEventListener("visibilitychange", limitHours);
    };
  }, []);

  return (
    <form
      action="/search"
      method="get"
      onSubmit={limitHours}
      aria-label="Find a court"
      className="on-light grid grid-cols-2 gap-2 rounded-2xl bg-surface/95 p-2 shadow-xl shadow-black/20 backdrop-blur sm:flex sm:items-stretch"
    >
      <SearchField id="search-date" label="Date" icon="calendar" className="col-span-2">
        <input
          ref={date}
          id="search-date"
          name="date"
          type="date"
          required
          onChange={limitHours}
          className={`${control} relative [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:inset-0 [&::-webkit-calendar-picker-indicator]:h-full [&::-webkit-calendar-picker-indicator]:w-full [&::-webkit-calendar-picker-indicator]:cursor-pointer [&::-webkit-calendar-picker-indicator]:opacity-0`}
        />
      </SearchField>
      <SearchField id="search-start" label="Start" icon="clock">
        <select ref={start} id="search-start" name="start" defaultValue="18" className={`${control} cursor-pointer`}>
          {HOURS.map((h) => (
            <option key={h} value={h} disabled={h < firstHour}>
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
