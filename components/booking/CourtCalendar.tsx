"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/cn";
import { hour12, peso, WEEKDAY_LONG, WEEKDAY_SHORT } from "@/lib/schedule";
import {
  addDaysToDateString,
  formatManila,
  manilaDateHourToUtc,
  manilaDateString,
  manilaHour,
  startOfManilaWeek,
  weekDates,
  weekdayOfDateString,
} from "@/lib/time";
import { bookingTimeLabel, hoursLabel } from "@/lib/bookings/status";
import {
  isSelected,
  selectCell,
  selectionTotal,
  toCells,
  validSelection,
  visibleHours,
  type CellState,
  type Selection,
  type WeekCell,
  type WeekRow,
} from "@/lib/bookings/week";
import { Button, LinkButton } from "@/components/ui/Button";
import { Alert } from "@/components/ui/Alert";
import { Icon } from "@/components/layout/Icon";
import { BookingSheet } from "./BookingSheet";

export interface CourtCalendarProps {
  courtId: string;
  courtName: string;
  venueName: string;
  /** This page's path, for "log in and come back". */
  returnPath: string;
  /** Last bookable Manila date, `YYYY-MM-DD`. */
  bookableUntil: string | null;
  cutoffHours: number;
  policyNote: string | null;
  rateLines: Array<{ days: string; range: string; rate: string; label: string | null }>;
  /** Preselect these hours (from search), if they're still available. */
  initialStart?: string | null;
  initialHours?: number | null;
}

const CELL_STYLES: Record<CellState, string> = {
  available: "bg-surface text-text ring-1 ring-inset ring-border hover:bg-primary-light hover:ring-primary/40",
  closed: "bg-closed-soft text-closed",
  pending: "bg-pending-soft text-pending",
  open_play: "bg-openplay-soft text-openplay ring-1 ring-inset ring-openplay/30 hover:ring-openplay",
  booked: "bg-booked-soft text-booked",
  outside: "bg-closed-soft/50 text-muted/70",
  unavailable: "bg-closed-soft/50 text-muted/70",
  past: "bg-background text-muted/50",
};

const STATE_TEXT: Record<CellState, string> = {
  available: "Available",
  closed: "Closed",
  pending: "Held, waiting for the owner",
  open_play: "Open Play",
  booked: "Booked",
  outside: "Outside opening hours",
  unavailable: "Not open for booking yet",
  past: "Past",
};

function cellText(cell: WeekCell, selected: boolean, name?: string): string {
  if (selected) return `✓ ${peso(cell.rate ?? 0)}`;
  switch (cell.state) {
    case "available":
      return peso(cell.rate ?? 0);
    case "closed":
      return "Closed";
    case "pending":
      return cell.isMine ? "Yours ⏳" : "Held";
    case "open_play":
      return cell.spotsLeft ? `Join · ${cell.spotsLeft}` : "Open Play";
    case "booked":
      return cell.isMine ? "Yours" : (name ?? "Booked");
    case "outside":
      return "—";
    case "unavailable":
      return "Not yet";
    case "past":
      return cell.isMine ? "Yours" : "";
  }
}

export function CourtCalendar(props: CourtCalendarProps) {
  const { courtId, bookableUntil } = props;
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();

  const [thisWeek] = useState(() => startOfManilaWeek(new Date()));
  const [today] = useState(() => manilaDateString(new Date()));
  // Search links open on the searched week with those hours picked.
  const initial = props.initialStart && props.initialHours ? { start: props.initialStart, hours: props.initialHours } : null;
  const preselect = useRef(initial);
  const [weekStart, setWeekStart] = useState(() => {
    const week = initial ? startOfManilaWeek(initial.start) : thisWeek;
    return week > thisWeek ? week : thisWeek;
  });
  const [loaded, setLoaded] = useState<{ week: string; cells: WeekCell[] } | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [activeDay, setActiveDay] = useState(() =>
    Math.max(0, weekDates(weekStart).indexOf(initial ? manilaDateString(initial.start) : today)),
  );
  const [focusIndex, setFocusIndex] = useState<number | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  // Names by slot start; only signed-in users can fetch them.
  const [names, setNames] = useState<Map<string, string>>(new Map());
  const [notice, setNotice] = useState<string | null>(null);

  const scrollRef = useRef<HTMLDivElement>(null);
  const headRef = useRef<HTMLDivElement>(null);
  const scrolledWeek = useRef<string | null>(null);

  // Load the week (and again on every live update).
  useEffect(() => {
    let ignore = false;
    supabase.rpc("get_court_week", { p_court_id: courtId, p_week_start: weekStart }).then(({ data, error }) => {
      if (ignore) return;
      if (error) {
        setLoadError("We couldn't load the schedule. Check your connection and try again.");
        return;
      }
      setLoadError(null);
      const cells = toCells(data as WeekRow[]);
      setLoaded({ week: weekStart, cells });
      const want = preselect.current;
      if (want) {
        preselect.current = null;
        const start = cells.findIndex((c) => c.slotStart === new Date(want.start).toISOString());
        const sel = start >= 0 ? validSelection(cells, { start, count: want.hours }) : null;
        if (sel && start + want.hours <= cells.length) setSelection(sel);
        else setNotice("Those hours aren't available anymore. Pick another time below.");
      }
    });
    return () => {
      ignore = true;
    };
  }, [supabase, courtId, weekStart, reloadKey]);

  useEffect(() => {
    if (!signedIn) return;
    let ignore = false;
    supabase.rpc("get_court_week_names", { p_court_id: courtId, p_week_start: weekStart }).then(({ data }) => {
      // On an error the cells simply keep saying "Booked".
      if (ignore) return;
      setNames(new Map((data ?? []).map((r) => [new Date(r.slot_start).toISOString(), r.name])));
    });
    return () => {
      ignore = true;
    };
  }, [supabase, courtId, weekStart, reloadKey, signedIn]);

  // Live updates: the court's public topic carries only "something changed".
  // The minute timer moves "past" along and catches expired holds.
  useEffect(() => {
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

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSignedIn(!!data.session));
  }, [supabase]);

  const cells = loaded?.week === weekStart && loaded.cells.length === 168 ? loaded.cells : null;
  const sel = cells ? validSelection(cells, selection) : null;
  const lostSelection = !!selection && !!cells && !sel;
  const dates = weekDates(weekStart);
  const hours = cells ? visibleHours(cells) : Array.from({ length: 16 }, (_, i) => 6 + i);

  // Open at the current hour this week, or 6 AM on later weeks.
  useEffect(() => {
    if (!cells || scrolledWeek.current === weekStart || !scrollRef.current) return;
    scrolledWeek.current = weekStart;
    const want = sel && cells[sel.start] ? cells[sel.start].hour : weekStart === thisWeek ? manilaHour(new Date()) : 6;
    const hour = hours.find((h) => h >= want) ?? hours[0];
    const row = scrollRef.current.querySelector<HTMLElement>(`[data-hour="${hour}"]`);
    if (row) scrollRef.current.scrollTop = row.offsetTop - (headRef.current?.offsetHeight ?? 0);
  }, [cells, hours, sel, weekStart, thisWeek]);

  const canPrev = weekStart > thisWeek;
  const canNext = !!bookableUntil && addDaysToDateString(weekStart, 7) <= bookableUntil;

  function goToWeek(week: string) {
    setWeekStart(week);
    setSelection(null);
    setFocusIndex(null);
    setNotice(null);
    setActiveDay(week === thisWeek ? Math.max(0, weekDates(week).indexOf(today)) : 0);
  }

  function pick(index: number) {
    if (!cells) return;
    const openPlay = cells[index]?.state === "open_play" ? cells[index].openPlayId : null;
    if (openPlay) {
      router.push(`/open-play/${openPlay}`);
      return;
    }
    setNotice(null);
    const next = selectCell(cells, sel, index);
    // Tapped a later hour but couldn't extend to it (a taken hour in between, or over 12).
    const refusedExtend = !!sel && index >= sel.start + sel.count && next?.start === index && next.count === 1;
    if (refusedExtend) {
      setNotice("Hours in one booking must be back to back, up to 12. We started a new selection from that hour.");
    }
    setSelection(next);
    setFocusIndex(index);
  }

  function onCellKey(e: KeyboardEvent<HTMLButtonElement>, index: number) {
    const day = Math.floor(index / 24);
    const hour = index % 24;
    const pos = hours.indexOf(hour);
    let nextDay = day;
    let nextHour = hour;
    if (e.key === "ArrowUp") nextHour = hours[Math.max(0, pos - 1)];
    else if (e.key === "ArrowDown") nextHour = hours[Math.min(hours.length - 1, pos + 1)];
    else if (e.key === "ArrowLeft") nextDay = Math.max(0, day - 1);
    else if (e.key === "ArrowRight") nextDay = Math.min(6, day + 1);
    else if (e.key === "Home") nextHour = hours[0];
    else if (e.key === "End") nextHour = hours[hours.length - 1];
    else return;
    e.preventDefault();
    const next = nextDay * 24 + nextHour;
    setFocusIndex(next);
    setActiveDay(nextDay);
    requestAnimationFrame(() => document.getElementById(`cell-${courtId}-${next}`)?.focus());
  }

  // Roving tab stop: one cell in the grid is reachable with Tab.
  const firstAvailable = cells?.findIndex((c) => c.state === "available" && hours.includes(c.hour)) ?? -1;
  const tabStop = focusIndex ?? sel?.start ?? (firstAvailable >= 0 ? firstAvailable : activeDay * 24 + hours[0]);

  const selStart = sel && cells ? cells[sel.start] : null;
  const selEnd = sel && cells ? cells[sel.start + sel.count - 1] : null;
  const total = cells ? selectionTotal(cells, sel) : 0;
  const weekLabel = `${formatManila(manilaDateHourToUtc(dates[0], 12), "MMM d")} – ${formatManila(
    manilaDateHourToUtc(dates[6], 12),
    "MMM d, yyyy",
  )}`;

  return (
    <section aria-labelledby={`cal-${courtId}`} className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id={`cal-${courtId}`} className="text-lg font-semibold">
            Book this court
          </h2>
          <p className="text-sm text-muted">
            {bookableUntil
              ? `Tap the hours you want. Open for booking through ${formatManila(manilaDateHourToUtc(bookableUntil, 12), "MMMM d")}.`
              : "This court isn't taking bookings yet."}
          </p>
        </div>
        <div className="grid w-full grid-cols-[auto_1fr_auto] gap-2 md:flex md:w-auto md:items-center">
          <Button variant="secondary" className="min-w-14" onClick={() => goToWeek(addDaysToDateString(weekStart, -7))} disabled={!canPrev} aria-label="Previous week">
            <Icon name="chevronLeft" />
          </Button>
          <Button
            variant="secondary"
            onClick={() => {
              // Already on this week: just go back to today, keeping the picked hours.
              if (weekStart === thisWeek) setActiveDay(Math.max(0, dates.indexOf(today)));
              else goToWeek(thisWeek);
            }}
          >
            <Icon name="calendar" />
            This week
          </Button>
          <Button variant="secondary" className="min-w-14" onClick={() => goToWeek(addDaysToDateString(weekStart, 7))} disabled={!canNext} aria-label="Next week">
            <Icon name="chevronRight" />
          </Button>
          <label className="sr-only" htmlFor={`date-${courtId}`}>
            Jump to date
          </label>
          <input
            id={`date-${courtId}`}
            type="date"
            min={today}
            max={bookableUntil ?? undefined}
            className="col-span-3 min-h-11 w-full min-w-0 rounded-xl border border-border bg-surface px-4 text-sm md:w-auto"
            onChange={(e) => {
              const v = e.target.value;
              if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return;
              const week = startOfManilaWeek(manilaDateHourToUtc(v, 12));
              goToWeek(week < thisWeek ? thisWeek : week);
              setActiveDay(Math.max(0, weekDates(week).indexOf(v)));
            }}
          />
        </div>
      </div>

      {props.rateLines.length > 0 && (
        <div className="flex items-center gap-3 rounded-xl bg-primary-light px-4 py-3 text-primary-dark shadow-sm">
          <Icon name="coins" className="h-6 w-6 shrink-0 text-primary" />
          <ul className="min-w-0 space-y-1 text-sm">
            {props.rateLines.map((l, i) => (
              <li key={i} className="flex flex-wrap items-baseline gap-x-2">
                {i === 0 && <span className="text-base font-bold">Rates:</span>}
                <span>
                  {l.days !== "Every day" && `${l.days} `}
                  {l.range}
                </span>
                <span className="text-lg font-bold text-primary">{l.rate}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <Legend />

      <p className="text-base font-bold" aria-live="polite">
        {weekLabel}
      </p>

      {/* Mobile: one day at a time */}
      <div role="tablist" aria-label="Day" className="-mx-1 flex gap-2 overflow-x-auto p-1 pb-2 md:hidden">
        {dates.map((d, i) => (
          <button
            key={d}
            type="button"
            role="tab"
            aria-selected={i === activeDay}
            onClick={() => setActiveDay(i)}
            className={cn(
              "flex min-h-16 min-w-13 flex-1 flex-col items-center justify-center rounded-xl text-sm font-medium",
              i === activeDay ? "bg-primary text-on-primary" : "bg-surface text-text ring-1 ring-border",
            )}
          >
            <span>{WEEKDAY_SHORT[weekdayOfDateString(d)]}</span>
            <span className="text-base">{Number(d.slice(8))}</span>
          </button>
        ))}
      </div>

      {loadError && (
        <Alert tone="error">
          {loadError}{" "}
          <button type="button" className="font-semibold underline" onClick={() => setReloadKey((k) => k + 1)}>
            Try again
          </button>
        </Alert>
      )}

      <div
        ref={scrollRef}
        className="relative max-h-120 overflow-y-auto rounded-card border border-border bg-surface"
        aria-busy={!cells}
      >
        <div
          role="grid"
          aria-label={`${props.courtName} schedule, ${weekLabel}`}
          aria-rowcount={hours.length + 1}
          className="min-w-0"
        >
          <div
            ref={headRef}
            role="row"
            className="sticky top-0 z-10 grid grid-cols-[3.5rem_1fr] gap-1 border-b border-border bg-surface px-2 py-2 md:grid-cols-[3.5rem_repeat(7,minmax(0,1fr))]"
          >
            <span role="columnheader">
              <span className="sr-only">Time</span>
            </span>
            {dates.map((d, i) => (
              <span
                key={d}
                role="columnheader"
                className={cn(
                  "text-center text-xs font-semibold",
                  i !== activeDay && "hidden md:block",
                  d === today ? "text-primary" : "text-muted",
                )}
              >
                {WEEKDAY_SHORT[weekdayOfDateString(d)]} {Number(d.slice(8))}
                {d === today && <span className="sr-only"> (today)</span>}
              </span>
            ))}
          </div>

          {hours.map((hour) => (
            <div
              key={hour}
              role="row"
              data-hour={hour}
              className="grid grid-cols-[3.5rem_1fr] gap-1 px-2 py-0.5 md:grid-cols-[3.5rem_repeat(7,minmax(0,1fr))]"
            >
              <span role="rowheader" className="flex items-center text-xs font-medium text-muted">
                {hour12(hour)}
              </span>
              {dates.map((d, dayIdx) => {
                const index = dayIdx * 24 + hour;
                const cell = cells?.[index];
                const hidden = dayIdx !== activeDay && "hidden md:flex";
                if (!cell) {
                  return (
                    <span key={d} role="gridcell" className={cn("flex h-11 animate-pulse rounded-lg bg-border/40", hidden)} />
                  );
                }
                const selected = isSelected(sel, index);
                const name = cell.state === "booked" && !cell.isMine ? names.get(new Date(cell.slotStart).toISOString()) : undefined;
                const label = `${WEEKDAY_LONG[weekdayOfDateString(d)]}, ${formatManila(cell.slotStart, "MMMM d")}, ${hour12(
                  hour,
                )} to ${hour12(hour + 1)}: ${cell.isMine ? "your booking, " : ""}${STATE_TEXT[cell.state]}${name ? ` by ${name}` : ""}${cell.closedReason ? ` (${cell.closedReason})` : ""}${
                  cell.state === "open_play" ? `, ${cell.spotsLeft ? `${cell.spotsLeft} spots left, open to join` : "full"}` : ""
                }${
                  cell.state === "available" && cell.rate !== null ? `, ${peso(cell.rate)}` : ""
                }${selected ? ", selected" : ""}`;
                return (
                  <span key={d} role="gridcell" className={cn("flex", hidden)}>
                    <button
                      id={`cell-${courtId}-${index}`}
                      type="button"
                      tabIndex={index === tabStop ? 0 : -1}
                      aria-label={label}
                      title={cell.closedReason ? `Closed – ${cell.closedReason}` : undefined}
                      aria-pressed={cell.state === "available" ? selected : undefined}
                      aria-disabled={(cell.state !== "available" && cell.state !== "open_play") || undefined}
                      onClick={() => pick(index)}
                      onKeyDown={(e) => onCellKey(e, index)}
                      className={cn(
                        "flex h-11 w-full items-center justify-center rounded-lg text-xs font-semibold tabular-nums transition-colors",
                        selected ? "bg-primary text-on-primary" : CELL_STYLES[cell.state],
                        cell.state !== "available" && cell.state !== "open_play" && "cursor-default",
                        cell.isMine && !selected && "ring-2 ring-inset ring-primary/50",
                      )}
                    >
                      <span className={cn("px-1", name && "line-clamp-2 break-words text-[11px] leading-tight")} title={name}>
                        {cellText(cell, selected, name)}
                      </span>
                    </button>
                  </span>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      {(notice || lostSelection) && (
        <Alert tone="warning">
          {lostSelection ? "Someone just booked part of the hours you picked. Please choose again." : notice}
        </Alert>
      )}

      {/* Selection bar: sticky above the mobile tab bar */}
      <div
        className={cn(
          "sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 md:bottom-4",
          !sel && "pointer-events-none opacity-0",
        )}
        aria-hidden={!sel}
      >
        {sel && selStart && selEnd && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-primary/30 bg-surface p-4 shadow-lg">
            <div className="min-w-0" aria-live="polite">
              <p className="font-semibold">
                {bookingTimeLabel(selStart.slotStart, new Date(new Date(selEnd.slotStart).getTime() + 3600_000))}
              </p>
              <p className="text-sm text-muted">
                {hoursLabel(sel.count)} · <span className="font-semibold text-text">{peso(total)}</span>
              </p>
            </div>
            <div className="flex gap-2">
              <Button variant="ghost" onClick={() => setSelection(null)}>
                Clear
              </Button>
              {signedIn === false ? (
                <LinkButton
                  external
                  // Keep the picked hours through the login, so they are still picked on return.
                  href={`/login?next=${encodeURIComponent(
                    `${props.returnPath}${props.returnPath.includes("?") ? "&" : "?"}start=${encodeURIComponent(selStart.slotStart)}&hours=${sel.count}`,
                  )}`}
                >
                  Log in to book
                </LinkButton>
              ) : (
                <Button onClick={() => setSheetOpen(true)}>Review booking</Button>
              )}
            </div>
          </div>
        )}
      </div>

      {sheetOpen && sel && selStart && (
        <BookingSheet
          courtId={courtId}
          courtName={props.courtName}
          venueName={props.venueName}
          startsAt={selStart.slotStart}
          hours={sel.count}
          cutoffHours={props.cutoffHours}
          policyNote={props.policyNote}
          returnPath={props.returnPath}
          onClose={(reason) => {
            setSheetOpen(false);
            if (reason === "taken") {
              setSelection(null);
              setReloadKey((k) => k + 1);
            }
          }}
        />
      )}
    </section>
  );
}

function Legend() {
  const items: Array<{ text: ReactNode; label: string; className: string }> = [
    { text: <span className="h-2.5 w-2.5 rounded-full bg-primary" />, label: "Available", className: CELL_STYLES.available },
    { text: <Icon name="check" className="h-4 w-4" />, label: "Your pick", className: "bg-primary text-on-primary" },
    { text: "Hold", label: "Pending (held)", className: CELL_STYLES.pending },
    { text: "Join", label: "Open Play (spots left)", className: CELL_STYLES.open_play },
    { text: "Booked", label: "Booked", className: CELL_STYLES.booked },
    { text: "Closed", label: "Closed by the venue", className: CELL_STYLES.closed },
    { text: "—", label: "Outside hours / not yet open", className: CELL_STYLES.outside },
    { text: "", label: "Past", className: cn(CELL_STYLES.past, "ring-1 ring-inset ring-border") },
  ];
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-3 text-xs text-text" aria-label="Legend">
      {items.map((i) => (
        <li key={i.label} className="flex items-center gap-2">
          <span aria-hidden="true" className={cn("inline-flex h-8 min-w-11 items-center justify-center rounded-lg px-2 text-xs font-semibold", i.className)}>
            {i.text}
          </span>
          <span className="max-w-36">{i.label}</span>
        </li>
      ))}
    </ul>
  );
}
