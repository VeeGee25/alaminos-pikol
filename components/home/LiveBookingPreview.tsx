"use client";

import Link from "next/link";
import { useState } from "react";
import { buttonClasses } from "@/components/ui/Button";
import type { CellState, WeekCell } from "@/lib/bookings/week";
import { cn } from "@/lib/cn";
import type { FeaturedCourt } from "@/lib/home/queries";
import { dayTabs, defaultDay, previewSlots, rateBands } from "@/lib/home/preview";
import { hour12, peso } from "@/lib/schedule";

const cellStyles: Partial<Record<CellState, string>> = {
  pending: "border-transparent bg-pending-soft text-pending",
  booked: "border-transparent bg-closed-soft text-closed",
  open_play: "border-transparent bg-closed-soft text-closed",
  closed: "border-transparent bg-closed-soft text-closed",
};

const STATE_LABEL: Partial<Record<CellState, string>> = {
  pending: "Pending",
  booked: "Booked",
  open_play: "Open Play",
  closed: "Closed",
};

function Swatch({ className }: { className: string }) {
  return <span className={cn("inline-block h-2.5 w-2.5 rounded-sm border", className)} />;
}

/**
 * The home page booking card with a real court: this week's hours, prices and
 * status. Tap a free hour, then "Book this hour" opens the court's booking
 * page with that hour picked.
 */
export function LiveBookingPreview({ data }: { data: FeaturedCourt }) {
  const { court, venue, cells } = data;
  const tabs = dayTabs(cells);
  const [day, setDay] = useState<string | null>(() => defaultDay(cells));
  const [picked, setPicked] = useState<WeekCell | null>(null);
  const slots = day ? previewSlots(cells, day) : [];
  const bands = day ? rateBands(cells, day) : [];
  const courtHref = `/venues/${venue.slug}/courts/${court.id}`;
  const bookHref = picked ? `${courtHref}?start=${encodeURIComponent(picked.slotStart)}&hours=1` : courtHref;
  const pickedTab = picked ? tabs.find((t) => t.day === picked.day) : null;

  return (
    <section
      aria-label={`Book ${court.name} at ${venue.name}`}
      className="relative mx-auto w-full max-w-md rounded-card border border-border bg-surface p-5 shadow-2xl shadow-primary/10 lg:max-w-none"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-base font-bold">{court.name}</p>
          <p className="truncate text-xs text-muted">
            <Link href={`/venues/${venue.slug}`} className="hover:underline">
              {venue.name}
            </Link>
            {" · "}
            {court.isIndoor ? "Indoor" : "Outdoor"}
            {court.hasLights && " · Lights"}
          </p>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-primary-light px-2.5 py-1 text-[11px] font-semibold text-primary">
          <span aria-hidden="true" className="relative flex h-1.5 w-1.5">
            <span className="absolute inline-flex h-full w-full rounded-full bg-primary opacity-60 motion-safe:animate-ping" />
            <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-primary" />
          </span>
          Live
        </span>
      </div>

      <div role="group" aria-label="Day" className="mt-4 grid grid-cols-7 gap-1.5">
        {tabs.map((t) => {
          const active = t.day === day;
          return (
            <button
              key={t.day}
              type="button"
              aria-pressed={active}
              onClick={() => {
                setDay(t.day);
                setPicked(null);
              }}
              className={cn(
                "flex flex-col items-center rounded-lg border py-1.5 transition-colors",
                active ? "border-primary bg-primary text-on-primary" : "border-border bg-background text-text hover:border-primary/50",
              )}
            >
              <span className={cn("text-[10px]", active ? "text-on-primary" : "text-muted")}>{t.weekday}</span>
              <span className="text-sm font-semibold">{t.date}</span>
            </button>
          );
        })}
      </div>

      {bands.length > 0 && <p className="mt-3 text-[11px] text-muted">{bands.join(" · ")}</p>}

      {slots.length === 0 ? (
        <p className="mt-3 rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted">
          No more open hours this day. Try another day.
        </p>
      ) : (
        <div role="group" aria-label="Hours" className="mt-3 grid grid-cols-3 gap-2">
          {slots.map((s) => {
            const label = hour12(s.hour);
            if (s.state !== "available") {
              return (
                <div
                  key={s.slotStart}
                  className={cn("flex flex-col items-center rounded-xl border-[1.5px] py-2", cellStyles[s.state])}
                >
                  <span className="text-sm font-semibold">{label}</span>
                  <span className="text-[11px] opacity-90">{STATE_LABEL[s.state] ?? "Unavailable"}</span>
                </div>
              );
            }
            const isPicked = picked?.slotStart === s.slotStart;
            return (
              <button
                key={s.slotStart}
                type="button"
                aria-pressed={isPicked}
                aria-label={`${label}, ${peso(s.rate ?? 0)}`}
                onClick={() => setPicked(isPicked ? null : s)}
                className={cn(
                  "flex flex-col items-center rounded-xl border-[1.5px] py-2 transition-colors",
                  isPicked ? "border-primary bg-primary text-on-primary" : "border-primary bg-surface text-primary hover:bg-primary-light",
                )}
              >
                <span className="text-sm font-semibold">{label}</span>
                <span className="text-[11px] opacity-90">{peso(s.rate ?? 0)}</span>
              </button>
            );
          })}
        </div>
      )}

      <div aria-hidden="true" className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted">
        <span className="inline-flex items-center gap-1.5">
          <Swatch className="border-primary bg-surface" /> Available
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Swatch className="border-primary bg-primary" /> Your pick
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Swatch className="border-transparent bg-pending-soft" /> Pending
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Swatch className="border-transparent bg-closed-soft" /> Booked
        </span>
      </div>

      <div className="mt-4 flex items-end justify-between gap-3 border-t border-border pt-4">
        <div aria-live="polite">
          {picked ? (
            <>
              <p className="text-xs text-muted">
                {pickedTab?.weekday} · {hour12(picked.hour)} · 1 hour
              </p>
              <p className="text-2xl font-bold">{peso(picked.rate ?? 0)}</p>
            </>
          ) : (
            <p className="text-sm text-muted">Tap a free hour</p>
          )}
        </div>
        <Link href={bookHref} className={buttonClasses()}>
          {picked ? "Book this hour" : "See full schedule"}
        </Link>
      </div>
      <p className="mt-3 text-[11px] text-muted">
        The owner replies within 5 minutes, or your booking is accepted automatically.
      </p>
    </section>
  );
}
