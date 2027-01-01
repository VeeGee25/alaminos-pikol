"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { Icon } from "@/components/layout/Icon";
import { LinkButton } from "@/components/ui/Button";
import { Select } from "@/components/ui/Select";
import { hoursLabel } from "@/lib/bookings/status";
import {
  isSelected,
  MAX_BOOKING_HOURS,
  selectCell,
  selectionTotal,
  toCells,
  validSelection,
  type CellState,
  type Selection,
  type WeekCell,
  type WeekRow,
} from "@/lib/bookings/week";
import { cn } from "@/lib/cn";
import type { FeaturedCourts } from "@/lib/home/queries";
import { cellStatusLabel, dayCells, dayTabs, defaultDay, rateBands } from "@/lib/home/preview";
import { hour12, peso } from "@/lib/schedule";
import type { createClient } from "@/lib/supabase/client";
import { formatManila, manilaDateString } from "@/lib/time";

const busyStyles: Partial<Record<CellState, string>> = {
  pending: "border-transparent bg-pending-soft text-pending",
  booked: "border-transparent bg-booked-soft text-booked",
  open_play: "border-transparent bg-openplay-soft text-openplay",
  closed: "border-transparent bg-closed-soft text-closed",
};
const offStyle = "border-dashed border-white/30 bg-white/5 text-white/85";
/** Free hours listed before "More hours". */
const SHOWN_OPEN = 8;

function Swatch({ className }: { className: string }) {
  return <span className={cn("inline-block h-2.5 w-2.5 rounded-sm border", className)} />;
}

/**
 * A booking card with real courts: pick a venue and court, a day,
 * then a start hour and an end hour to select the whole run (every hour in
 * between must be free, up to 12). "Request booking" opens the court's booking page
 * with those hours picked. Updates live from the court's broadcast topic,
 * and every minute so past hours roll over.
 */
export function LiveBookingPreview({ data }: { data: FeaturedCourts }) {
  const { courts } = data;
  // The server already sent the first week; the Supabase client (large) is only
  // fetched once the card is near the viewport, for live updates.
  const sectionRef = useRef<HTMLElement>(null);
  const [loadError, setLoadError] = useState(false);
  const [importKey, setImportKey] = useState(0);
  const [supabase, setSupabase] = useState<ReturnType<typeof createClient> | null>(null);
  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    let cancelled = false;
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        io.disconnect();
        void import("@/lib/supabase/client")
          .then((m) => {
            if (!cancelled) setSupabase(m.createClient());
          })
          .catch(() => {
            if (!cancelled) setLoadError(true);
          });
      },
      { rootMargin: "400px" },
    );
    io.observe(el);
    return () => {
      cancelled = true;
      io.disconnect();
    };
  }, [importKey]);
  const pickerId = useId();
  // The hour that Tab lands on; arrow keys move from there.
  const [focusAt, setFocusAt] = useState(0);

  const [courtId, setCourtId] = useState(courts[0].id);
  const [loaded, setLoaded] = useState<{ courtId: string; cells: WeekCell[] }>({
    courtId: courts[0].id,
    cells: data.initialCells,
  });
  const [reloadKey, setReloadKey] = useState(0);
  const retry = () => {
    if (supabase) setReloadKey((k) => k + 1);
    else setImportKey((k) => k + 1);
  };
  const [day, setDay] = useState<string | null>(() => defaultDay(data.initialCells));
  const [selection, setSelection] = useState<Selection | null>(null);
  const [restarted, setRestarted] = useState(false);
  const [showAll, setShowAll] = useState(false);

  // (Re)load the week for the chosen court: on change, on every live update, and each minute.
  useEffect(() => {
    if (!supabase) return;
    let ignore = false;
    supabase
      .rpc("get_court_week", { p_court_id: courtId, p_week_start: manilaDateString(new Date()) })
      .then(({ data: rows, error }) => {
        if (ignore) return;
        if (error) {
          setLoadError(true);
          return;
        }
        setLoadError(false);
        setLoaded({ courtId, cells: toCells(rows as WeekRow[]) });
      });
    return () => {
      ignore = true;
    };
  }, [supabase, courtId, reloadKey]);

  useEffect(() => {
    if (!supabase) return;
    const channel = supabase
      .channel(`court:${courtId}`)
      .on("broadcast", { event: "slots_changed" }, () => setReloadKey((k) => k + 1))
      .subscribe();
    const timer = setInterval(() => setReloadKey((k) => k + 1), 60_000);
    return () => {
      clearInterval(timer);
      supabase.removeChannel(channel);
    };
  }, [supabase, courtId]);

  const court = courts.find((c) => c.id === courtId) ?? courts[0];
  const cells = loaded.courtId === courtId ? loaded.cells : null;
  const tabs = cells ? dayTabs(cells) : [];
  const activeDay = day && tabs.some((t) => t.day === day) ? day : (cells && defaultDay(cells)) || null;
  const hours = cells && activeDay ? dayCells(cells, activeDay) : [];
  const bands = cells && activeDay ? rateBands(cells, activeDay) : [];
  // Hours already gone by are left out, so today starts at what can still be booked.
  const upcoming = hours.filter(({ cell }) => cell.state !== "past");
  // A live update can take hours away from under the selection.
  const sel = cells ? validSelection(cells, selection) : null;
  const total = cells ? selectionTotal(cells, sel) : 0;

  // Roving tab stop over the bookable hours.
  const open = upcoming.filter(({ cell }) => cell.state === "available");
  // From the first free hour to the eighth; the rest waits behind "More hours".
  const from = open.length ? upcoming.indexOf(open[0]) : 0;
  const to = open.length ? upcoming.indexOf(open[Math.min(SHOWN_OPEN, open.length) - 1]) + 1 : SHOWN_OPEN;
  const shown = showAll ? upcoming : upcoming.slice(from, to);
  const hasMore = upcoming.length > to - from;
  const states = new Set(shown.map(({ cell }) => cell.state));
  const notOpen = [...states].some((s) => s !== "available" && !busyStyles[s]);
  const tabStop = shown.some(({ cell, index }) => cell.state === "available" && index === focusAt) ? focusAt : (open[0]?.index ?? 0);
  const onHourKey = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -4, ArrowDown: 4 }[e.key];
    if (!step) return;
    e.preventDefault();
    // Move by grid position, passing over hours that can't be picked.
    const grid = [...e.currentTarget.parentElement!.children] as HTMLElement[];
    for (let at = grid.indexOf(e.currentTarget) + step; at >= 0 && at < grid.length; at += step) {
      if (grid[at].tagName === "BUTTON") return grid[at].focus();
    }
  };

  const courtHref = `/venues/${court.venueSlug}/courts/${court.id}`;
  const bookHref =
    sel && cells ? `${courtHref}?start=${encodeURIComponent(cells[sel.start].slotStart)}&hours=${sel.count}` : courtHref;
  const selLabel =
    sel && cells
      ? `${tabs.find((t) => t.day === cells[sel.start].day)?.weekday ?? ""} · ${hour12(cells[sel.start].hour)}–${hour12(
          cells[sel.start].hour + sel.count,
        )} · ${hoursLabel(sel.count)}`
      : null;

  // Venues in order, each with its courts, for the picker.
  const groups = courts.reduce<Array<{ venue: string; items: typeof courts }>>((acc, c) => {
    const last = acc[acc.length - 1];
    if (last && last.venue === c.venueName) last.items.push(c);
    else acc.push({ venue: c.venueName, items: [c] });
    return acc;
  }, []);

  return (
    <section
      ref={sectionRef}
      aria-label="Book a court"
      className="relative mx-auto w-full max-w-md overflow-clip rounded-card bg-gradient-to-br from-primary via-primary-dark to-primary-deep p-3 sm:p-5 text-white shadow-2xl shadow-primary/30 ring-2 ring-accent/70 lg:max-w-none"
    >
      <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-accent/25 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-20 -left-10 h-48 w-48 rounded-full bg-leaf/40 blur-3xl" />
      <div className="relative">
        <div className="on-light min-w-0">
          <label htmlFor={pickerId} className="text-xs font-semibold uppercase tracking-wide text-white">
            Venue and court
          </label>
          <Select
            id={pickerId}
            value={courtId}
            onChange={(e) => {
              setCourtId(e.target.value);
              setSelection(null);
              setRestarted(false);
              setShowAll(false);
            }}
            className="mt-1 border-transparent font-semibold text-text"
          >
            {groups.map((g) => (
              <optgroup key={g.venue} label={g.venue}>
                {g.items.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.venueName} · {c.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </Select>
        </div>
      <p className="mt-1.5 text-xs text-white/90">
        <Link href={`/venues/${court.venueSlug}`} className="inline-flex min-h-11 items-center underline underline-offset-2">
          View venue
        </Link>
        {" · "}
        {court.isIndoor ? "Indoor" : "Outdoor"}
        {court.hasLights && " · Lights"}
      </p>

      {loadError && !cells ? (
        <p className="mt-4 rounded-xl border border-dashed border-white/30 p-6 text-center text-sm text-white/80">
          We couldn&apos;t load this court&apos;s schedule. Try another court or check your connection.
          <button type="button" onClick={retry} className="mx-auto mt-2 block min-h-11 px-4 font-semibold underline">
            Try again
          </button>
        </p>
      ) : !cells ? (
        <div aria-hidden="true" className="mt-4 h-80 animate-pulse rounded-xl bg-white/10" />
      ) : (
        <>
          {loadError && (
            <p role="status" className="mt-3 flex flex-wrap items-center gap-x-3 rounded-xl bg-pending-soft px-3 text-sm text-pending">
              <span className="py-2">Couldn&apos;t refresh. These hours may be out of date.</span>
              <button type="button" onClick={retry} className="min-h-11 font-semibold underline">
                Try again
              </button>
            </p>
          )}
          <div role="group" aria-label="Day" className="mt-2 flex gap-1 overflow-x-auto p-0.5">
            {tabs.map((t) => {
              const active = t.day === activeDay;
              return (
                <button
                  key={t.day}
                  type="button"
                  aria-pressed={active}
                  aria-label={formatManila(`${t.day}T12:00:00+08:00`, "EEEE, MMMM d")}
                  onClick={() => {
                    setDay(t.day);
                    setSelection(null);
                    setRestarted(false);
                    setShowAll(false);
                  }}
                  className={cn(
                    "min-w-9 sm:min-w-11 flex-1 shrink-0 flex min-h-12 flex-col items-center justify-center rounded-lg border py-1.5 transition-colors",
                    active
                      ? "border-accent bg-accent text-on-accent shadow-md shadow-accent/30"
                      : "border-white/15 bg-white/10 text-white hover:border-accent/70 hover:bg-white/15",
                  )}
                >
                  <span className={cn("text-xs", active ? "text-on-accent" : "text-white/90")}>{t.weekday}</span>
                  <span className="text-sm font-semibold">{t.date}</span>
                </button>
              );
            })}
          </div>

          <p className="mt-3 text-xs font-medium text-white">
            {bands.length > 0 ? bands.join(" · ") : "Not open this day."}
          </p>

          <div role="group" aria-label="Hours" className="mt-3 grid grid-cols-4 gap-1.5">
            {upcoming.length === 0 && <p className="col-span-4 py-4 text-center text-sm text-white/90">No more hours today. Pick another day.</p>}
            {shown.map(({ cell: s, index }) => {
              const label = hour12(s.hour);
              if (s.state !== "available") {
                return (
                  <div
                    key={s.slotStart}
                    className={cn("flex min-h-12 flex-col items-center justify-center rounded-lg border-[1.5px] py-1.5", busyStyles[s.state] ?? offStyle)}
                  >
                    <span className="text-xs font-semibold">{label}</span>
                    <span className="text-xs">{cellStatusLabel(s.state)}</span>
                  </div>
                );
              }
              const picked = isSelected(sel, index);
              return (
                <button
                  key={s.slotStart}
                  type="button"
                  tabIndex={index === tabStop ? 0 : -1}
                  onFocus={() => setFocusAt(index)}
                  onKeyDown={onHourKey}
                  aria-pressed={picked}
                  aria-label={`${label}, ${peso(s.rate ?? 0)}`}
                  onClick={() => {
                    const next = selectCell(cells, sel, index);
                    // Say so when a tap outside the run starts a new one instead of extending it.
                    setRestarted(!!sel && next?.count === 1 && next.start === index && (index < sel.start || index >= sel.start + sel.count));
                    setSelection(next);
                  }}
                  className={cn(
                    "flex min-h-12 flex-col items-center justify-center rounded-lg border-[1.5px] py-1.5 transition-colors",
                    picked
                      ? "border-accent bg-primary text-on-primary shadow-md shadow-accent/30"
                      : "border-transparent bg-surface text-primary hover:bg-primary-light",
                  )}
                >
                  <span className="inline-flex items-center gap-0.5 text-xs font-semibold">
                    {picked && <Icon name="check" className="h-3 w-3 [stroke-width:3.5]" />}
                    {label}
                  </span>
                  <span className="text-xs">{peso(s.rate ?? 0)}</span>
                </button>
              );
            })}
          </div>

          {hasMore && (
            <button type="button" aria-expanded={showAll} onClick={() => setShowAll((v) => !v)} className="mt-2 min-h-11 w-full rounded-lg border border-white/30 text-sm font-semibold hover:bg-white/10">
              {showAll ? "Fewer hours" : "More hours"}
            </button>
          )}

          <div aria-hidden="true" className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-white/90">
            {states.has("available") && (
              <span className="inline-flex items-center gap-1.5">
                <Swatch className="border-transparent bg-surface" /> Available
              </span>
            )}
            {sel && (
              <span className="inline-flex items-center gap-1.5">
                <Swatch className="border-accent bg-primary" /> Your pick
              </span>
            )}
            {states.has("pending") && (
              <span className="inline-flex items-center gap-1.5">
                <Swatch className="border-pending bg-pending-soft" /> Pending (held)
              </span>
            )}
            {states.has("booked") && (
              <span className="inline-flex items-center gap-1.5">
                <Swatch className="border-booked bg-booked-soft" /> Booked
              </span>
            )}
            {states.has("open_play") && (
              <span className="inline-flex items-center gap-1.5">
                <Swatch className="border-openplay bg-openplay-soft" /> Open Play
              </span>
            )}
            {states.has("closed") && (
              <span className="inline-flex items-center gap-1.5">
                <Swatch className="border-closed bg-closed-soft" /> Closed
              </span>
            )}
            {notOpen && (
              <span className="inline-flex items-center gap-1.5">
                <Swatch className="border-dashed border-white/30 bg-white/5" /> Not open
              </span>
            )}
          </div>
          {restarted && sel && (
            <p role="status" className="mt-3 rounded-xl bg-surface px-3 py-2 text-sm text-text">
              Hours in one booking must be back to back, up to {MAX_BOOKING_HOURS}. We started a new selection from that hour.
            </p>
          )}
        </>
      )}

      {/* With hours picked, the total and button stay in reach above the tab bar. */}
      <div
        className={cn(
          "mt-4 flex items-end justify-between gap-3 border-t border-white/15 pt-4",
          sel && "sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-10 -mx-2 rounded-xl border bg-primary-deep p-3 shadow-xl md:bottom-4",
        )}
      >
        <div aria-live="polite" className="min-w-0">
          {sel ? (
            <>
              <p className="text-xs text-white/90">{selLabel}</p>
              <p className="text-2xl font-bold text-accent">{peso(total)}</p>
            </>
          ) : (
            <p className="text-balance text-sm text-white">
              Tap an hour
              <span className="block text-xs text-white/90">Tap a later one to add more, up to {MAX_BOOKING_HOURS}</span>
            </p>
          )}
        </div>
        <LinkButton href={bookHref} variant="accent" className="shrink-0 font-semibold">
          {sel ? "Request booking" : "Full schedule"}
        </LinkButton>
      </div>
      <p className="mt-3 text-pretty text-xs text-white/90">
        The owner replies within 5 minutes, or your booking is accepted automatically.
      </p>
      </div>
    </section>
  );
}
