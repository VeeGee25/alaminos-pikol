"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { usePathname, useRouter } from "next/navigation";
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
  isOpenCell,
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
  contactNumber: string | null;
  /** Open on this day, and preselect these hours (from search) if still available. */
  initialStart?: string | null;
  /** Open on this day without picking any hours, `YYYY-MM-DD`. */
  initialDate?: string | null;
  initialHours?: number | null;
  /** Heading above the calendar; "Book this court" when the page already names it. */
  title?: string;
}

const CELL_STYLES: Record<CellState, string> = {
  available: "bg-surface text-text ring-1 ring-inset ring-border hover:bg-primary-light hover:ring-primary/40",
  closed: "bg-closed-soft text-closed",
  pending: "bg-pending-soft text-pending",
  open_play: "bg-openplay-soft text-openplay ring-1 ring-inset ring-openplay/30 hover:ring-openplay",
  booked: "bg-booked-soft text-booked",
  outside: "bg-closed-soft/50 text-muted",
  unavailable: "bg-closed-soft/50 text-muted",
  past: "bg-background text-muted",
};

const STATE_TEXT: Record<CellState, string> = {
  available: "Available",
  closed: "Closed",
  pending: "Held, waiting for the venue",
  open_play: "Open Play",
  booked: "Booked",
  outside: "Outside opening hours",
  unavailable: "Not open for booking yet",
  past: "Past",
};

/** Why tapping this hour picks nothing. */
function unavailableReason(cell: WeekCell): string {
  switch (cell.state) {
    case "closed":
      return cell.closedReason ? `Closed: ${cell.closedReason}.` : "Closed by the venue.";
    case "pending":
      return cell.isMine ? "Your request is waiting for the venue." : "Held while the venue answers another request.";
    case "booked":
      return cell.isMine ? "That's your booking." : "Already booked.";
    case "open_play":
      return "Open Play.";
    case "outside":
      return "The court isn't open then.";
    case "past":
      return "That hour has passed.";
    default:
      return "Not open for booking yet.";
  }
}

function cellText(cell: WeekCell, selected: boolean, name?: string): string {
  if (selected) return peso(cell.rate ?? 0);
  switch (cell.state) {
    case "available":
      return peso(cell.rate ?? 0);
    case "closed":
      return "Closed";
    case "pending":
      return cell.isMine ? "Your hold" : "Held";
    case "open_play":
      return cell.spotsLeft ? `Join · ${cell.spotsLeft}` : "Open Play";
    case "booked":
      return cell.isMine ? "Yours" : (name ?? "Booked");
    case "outside":
      return "—";
    case "unavailable":
      return "Not yet";
    case "past":
      return cell.isMine ? "Yours" : "Past";
  }
}

export function CourtCalendar(props: CourtCalendarProps) {
  const { courtId, bookableUntil } = props;
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const pathname = usePathname();

  const [thisWeek] = useState(() => startOfManilaWeek(new Date()));
  const [today] = useState(() => manilaDateString(new Date()));
  // Search and booking links open on that day, with any given hours picked.
  const initial = props.initialStart ? { start: props.initialStart, hours: props.initialHours ?? 0 } : null;
  const preselect = useRef(initial);
  const [weekStart, setWeekStart] = useState(() => {
    const from = initial?.start ?? (props.initialDate ? `${props.initialDate}T12:00:00+08:00` : null);
    const week = from ? startOfManilaWeek(from) : thisWeek;
    return week > thisWeek ? week : thisWeek;
  });
  const [loaded, setLoaded] = useState<{ key: string; cells: WeekCell[] } | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [activeDay, setActiveDay] = useState(() => {
    const day = initial ? manilaDateString(initial.start) : (props.initialDate ?? today);
    return Math.max(0, weekDates(weekStart).indexOf(day > today ? day : today));
  });
  const [focusIndex, setFocusIndex] = useState<number | null>(null);
  // What the review sheet is booking. Kept apart from the selection, so a live update can't unmount the sheet.
  const [sheet, setSheet] = useState<{ startsAt: string; hours: number } | null>(null);
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  // Names by slot start; only signed-in users can fetch them.
  const [names, setNames] = useState<Map<string, string>>(new Map());
  // `justIndex` offers to book only the tapped hour when a tap stretched the pick a long way.
  const [notice, setNotice] = useState<{ text: string; justIndex?: number } | null>(null);
  // Set after switching courts: the picked day and hours carry over if they're free there.
  const [switched, setSwitched] = useState(false);
  const [shownCourt, setShownCourt] = useState(courtId);
  // Scroll the restored pick into view once it's on screen.
  const reveal = useRef(false);

  if (shownCourt !== courtId) {
    setShownCourt(courtId);
    setSwitched(!!selection);
    setFocusIndex(null);
    setNotice(null);
    setLoadError(null);
    setNames(new Map());
    if (bookableUntil && weekStart > bookableUntil) {
      setWeekStart(thisWeek);
      setSelection(null);
      setActiveDay(Math.max(0, weekDates(thisWeek).indexOf(today)));
    }
  }

  const sectionRef = useRef<HTMLElement>(null);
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
      setLoaded({ key: `${courtId}:${weekStart}`, cells });
      const want = preselect.current;
      if (want) {
        preselect.current = null;
        if (!want.hours) return;
        const start = cells.findIndex((c) => c.slotStart === new Date(want.start).toISOString());
        const sel = start >= 0 ? validSelection(cells, { start, count: want.hours }) : null;
        // Bring the restored pick into view after logging in.
        if (sel && start + want.hours <= cells.length) {
          reveal.current = true;
          setSelection(sel);
        } else {
          setNotice({ text: "Those hours aren't available anymore. Pick another time." });
          sectionRef.current?.scrollIntoView({ block: "start" });
        }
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

  // Checked again on each URL change: logging in through the dialog keeps this calendar mounted.
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSignedIn(!!data.session));
  }, [supabase, pathname]);

  const cells = loaded?.key === `${courtId}:${weekStart}` && loaded.cells.length === 168 ? loaded.cells : null;
  const sel = cells ? validSelection(cells, selection) : null;
  const lostSelection = !!selection && !!cells && !sel;
  if (switched && sel) setSwitched(false);
  const dates = weekDates(weekStart);
  const hours = cells ? visibleHours(cells) : Array.from({ length: 16 }, (_, i) => 6 + i);
  // Phones show one day at a time, starting today.
  const firstDay = weekStart === thisWeek ? Math.max(0, dates.indexOf(today)) : 0;

  // The day strip on phones runs a week ahead from today, across into next week.
  const rollingEnd = addDaysToDateString(today, 6);
  const shownDate = dates[activeDay];
  const strip = (
    shownDate >= today && shownDate <= rollingEnd ? Array.from({ length: 7 }, (_, i) => addDaysToDateString(today, i)) : dates.slice(firstDay)
  ).filter((d) => d === shownDate || !bookableUntil || d <= bookableUntil);

  function showDay(day: string) {
    const week = startOfManilaWeek(manilaDateHourToUtc(day, 12));
    if (week !== weekStart) goToWeek(week);
    setActiveDay(weekDates(week).indexOf(day));
    setNotice(null);
  }

  // Phones also list the next day's early hours after this one, so a late game doesn't need a day change.
  const spill: number[] = [];
  if (cells && activeDay < 6) {
    for (let h = 0; h < 6 && isOpenCell(cells[(activeDay + 1) * 24 + h]); h++) spill.push((activeDay + 1) * 24 + h);
  }
  const isPast = (index: number) => cells?.[index]?.state === "past" && !cells[index].isMine;
  const dayOver = !!cells && hours.every((h) => isPast(activeDay * 24 + h));

  // Wide screens scroll the grid: open at the current hour this week, or 6 AM on later weeks.
  useEffect(() => {
    if (!cells || scrolledWeek.current === weekStart || !scrollRef.current) return;
    scrolledWeek.current = weekStart;
    const want = sel && cells[sel.start] ? cells[sel.start].hour : weekStart === thisWeek ? manilaHour(new Date()) : 6;
    const hour = hours.find((h) => h >= want) ?? hours[0];
    const row = scrollRef.current.querySelector<HTMLElement>(`[data-hour="${hour}"]`);
    if (row) scrollRef.current.scrollTop = row.offsetTop - (headRef.current?.offsetHeight ?? 0);
  }, [cells, hours, sel, weekStart, thisWeek]);

  // After the grid's own scroll above, so the restored pick ends up mid-screen.
  useEffect(() => {
    if (!reveal.current || !sel) return;
    reveal.current = false;
    const found = scrollRef.current?.querySelectorAll<HTMLElement>(`[data-cell="${sel.start}"]`) ?? [];
    Array.from(found)
      .find((el) => el.offsetParent)
      ?.scrollIntoView({ block: "center" });
  }, [sel]);

  const canPrev = weekStart > thisWeek;
  const canNext = !!bookableUntil && addDaysToDateString(weekStart, 7) <= bookableUntil;

  function goToWeek(week: string) {
    setWeekStart(week);
    setSelection(null);
    setFocusIndex(null);
    setNotice(null);
    setSwitched(false);
    setActiveDay(week === thisWeek ? Math.max(0, weekDates(week).indexOf(today)) : 0);
  }

  function pick(index: number) {
    if (!cells) return;
    const cell = cells[index];
    if (cell.state === "open_play" && cell.openPlayId) {
      router.push(`/open-play/${cell.openPlayId}`);
      return;
    }
    setFocusIndex(index);
    setSwitched(false);
    if (cell.state !== "available") {
      setNotice({ text: `${hour12(cell.hour)}: ${unavailableReason(cell)}` });
      return;
    }
    const next = selectCell(cells, sel, index);
    // Couldn't stretch the pick to this hour (a taken hour in between, or over 12).
    const refused = !!sel && (index < sel.start || index >= sel.start + sel.count) && next?.start === index && next.count === 1;
    const stretched = !!sel && !!next && next.count - sel.count >= 4;
    setNotice(
      refused
        ? { text: "Hours must be back to back, up to 12. Started again from this hour." }
        : stretched
          ? { text: `Extended to ${hoursLabel(next.count)}.`, justIndex: index }
          : null,
    );
    setSelection(next);
  }

  function onCellKey(e: KeyboardEvent<HTMLButtonElement>, index: number) {
    const day = Math.floor(index / 24);
    const hour = index % 24;
    const pos = hours.indexOf(hour);
    let nextDay = day;
    let nextHour = hour;
    if (e.key === "ArrowUp") nextHour = hours[Math.max(0, pos - 1)];
    else if (e.key === "ArrowDown") nextHour = hours[Math.min(hours.length - 1, pos + 1)];
    else if (e.key === "ArrowLeft") nextDay = Math.max(firstDay, day - 1);
    else if (e.key === "ArrowRight") nextDay = Math.min(6, day + 1);
    else if (e.key === "Home") nextHour = hours[0];
    else if (e.key === "End") nextHour = hours[hours.length - 1];
    else return;
    e.preventDefault();
    const next = nextDay * 24 + nextHour;
    setFocusIndex(next);
    setActiveDay(nextDay);
    requestAnimationFrame(() => {
      const found = scrollRef.current?.querySelectorAll<HTMLElement>(`[data-cell="${next}"]`) ?? [];
      Array.from(found).find((el) => el.offsetParent)?.focus();
    });
  }

  // Roving tab stop: one cell is reachable with Tab, always on the day phones are showing.
  const shown = (i: number) => (Math.floor(i / 24) === activeDay && !isPast(i)) || spill.includes(i);
  const preferred = focusIndex ?? sel?.start;
  const tabStop =
    preferred !== undefined && shown(preferred)
      ? preferred
      : (hours.map((h) => activeDay * 24 + h).find((i) => cells?.[i]?.state === "available") ??
        hours.map((h) => activeDay * 24 + h).find((i) => !isPast(i)) ??
        activeDay * 24 + hours[0]);

  const selStart = sel && cells ? cells[sel.start] : null;
  const selEnd = sel && cells ? cells[sel.start + sel.count - 1] : null;
  const total = cells ? selectionTotal(cells, sel) : 0;
  const timeLabel =
    selStart && selEnd
      ? bookingTimeLabel(selStart.slotStart, new Date(new Date(selEnd.slotStart).getTime() + 3600_000))
      : null;
  const message = lostSelection
    ? switched
      ? `Those hours aren't free on ${props.courtName}. Pick another time.`
      : "Someone just booked part of the hours you picked. Please choose again."
    : notice?.text;
  const justIndex = lostSelection ? undefined : notice?.justIndex;
  const weekLabel = `${formatManila(manilaDateHourToUtc(dates[0], 12), "MMM d")} – ${formatManila(
    manilaDateHourToUtc(dates[6], 12),
    "MMM d",
  )}`;
  const loginNext = selStart
    ? `${props.returnPath}${props.returnPath.includes("?") ? "&" : "?"}start=${encodeURIComponent(selStart.slotStart)}&hours=${sel!.count}`
    : props.returnPath;

  const heading = (
    <h2 id={`cal-${courtId}`} className="text-lg font-semibold">
      {props.title ?? "Book this court"}
    </h2>
  );

  if (!bookableUntil) {
    return (
      <section aria-labelledby={`cal-${courtId}`} className="space-y-1">
        {heading}
        <p className="text-sm text-muted">
          This court isn&apos;t taking bookings yet.
          {props.contactNumber && (
            <>
              {" "}
              <a href={`tel:${props.contactNumber}`} className="font-semibold text-primary underline">
                Call the venue
              </a>
            </>
          )}
        </p>
      </section>
    );
  }

  function renderCell(index: number, hidden: string | false) {
    const cell = cells?.[index];
    const d = dates[Math.floor(index / 24)];
    const hour = index % 24;
    if (!cell) {
      return <span key={index} role="gridcell" className={cn("flex h-11 rounded-lg bg-border/40", !loadError && "animate-pulse", hidden)} />;
    }
    const selected = isSelected(sel, index);
    const name = cell.state === "booked" && !cell.isMine ? names.get(new Date(cell.slotStart).toISOString()) : undefined;
    const label = `${WEEKDAY_LONG[weekdayOfDateString(d)]}, ${formatManila(cell.slotStart, "MMMM d")}, ${hour12(hour)} to ${hour12(
      hour + 1,
    )}: ${cell.isMine ? "your booking, " : ""}${STATE_TEXT[cell.state]}${name ? ` by ${name}` : ""}${cell.closedReason ? ` (${cell.closedReason})` : ""}${
      cell.state === "open_play" ? `, ${cell.spotsLeft ? `${cell.spotsLeft} spots left, open to join` : "full"}` : ""
    }${cell.state === "available" && cell.rate !== null ? `, ${peso(cell.rate)}` : ""}${selected ? ", selected" : ""}`;
    return (
      <span key={index} role="gridcell" className={cn("flex", hidden)}>
        <button
          data-cell={index}
          type="button"
          tabIndex={index === tabStop ? 0 : -1}
          aria-label={label}
          title={cell.closedReason ? `Closed – ${cell.closedReason}` : undefined}
          aria-pressed={cell.state === "available" ? selected : undefined}
          aria-disabled={(cell.state !== "available" && cell.state !== "open_play") || undefined}
          onClick={() => pick(index)}
          onKeyDown={(e) => onCellKey(e, index)}
          className={cn(
            "flex h-11 w-full items-center justify-center gap-1 rounded-lg text-xs font-semibold tabular-nums transition-colors",
            selected ? "bg-primary text-on-primary" : CELL_STYLES[cell.state],
            cell.state !== "available" && cell.state !== "open_play" && "cursor-default",
            cell.isMine && !selected && "ring-2 ring-inset ring-primary/50",
          )}
        >
          {selected && <Icon name="check" className="h-3.5 w-3.5 shrink-0" />}
          <span className={cn("px-1", name && "line-clamp-2 break-words leading-tight")} title={name}>
            {cellText(cell, selected, name)}
          </span>
        </button>
      </span>
    );
  }

  // Phones lay the day's hours out three to a line; wide screens give each hour a row.
  const rowClass = "flex flex-col gap-0.5 py-1 md:grid md:grid-cols-[3.5rem_repeat(7,minmax(0,1fr))] md:gap-1 md:px-2 md:py-0.5";

  return (
    <section ref={sectionRef} aria-labelledby={`cal-${courtId}`} className="scroll-mt-24 space-y-3">
      <div>
        {heading}
        <p className="text-sm text-pretty text-muted">
          Tap your start hour, then your last hour. Open through{" "}
          {formatManila(manilaDateHourToUtc(bookableUntil, 12), "MMMM d")}.
        </p>
      </div>

      <div className="flex items-center gap-2">
        <Button variant="secondary" className="min-w-11 px-3" onClick={() => goToWeek(addDaysToDateString(weekStart, -7))} disabled={!canPrev} aria-label="Previous week">
          <Icon name="chevronLeft" />
        </Button>
        <div className="min-w-0 flex-1 text-center">
          <p className="text-sm font-bold" aria-live="polite">
            {weekLabel}
          </p>
          {weekStart !== thisWeek && (
            <button type="button" className="min-h-11 px-2 text-xs font-semibold text-primary underline" onClick={() => goToWeek(thisWeek)}>
              Back to this week
            </button>
          )}
        </div>
        <Button variant="secondary" className="min-w-11 px-3" onClick={() => goToWeek(addDaysToDateString(weekStart, 7))} disabled={!canNext} aria-label="Next week">
          <Icon name="chevronRight" />
        </Button>
        <label className="relative inline-flex min-h-11 items-center gap-2 rounded-xl border border-border bg-surface px-3 text-sm font-semibold focus-within:ring-2 focus-within:ring-primary">
          <Icon name="calendar" />
          Date
          <input
            // Remounts when the shown day changes, so it never keeps an old date.
            key={dates[activeDay]}
            type="date"
            aria-label="Jump to date"
            min={today}
            max={bookableUntil}
            defaultValue={dates[activeDay] < today ? today : dates[activeDay]}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            onClick={(e) => {
              try {
                e.currentTarget.showPicker();
              } catch {
                // Older browsers open the picker on their own.
              }
            }}
            onChange={(e) => {
              const v = e.target.value;
              // Half-typed years fall outside the range and are ignored.
              if (v < today || v > bookableUntil) return;
              const week = startOfManilaWeek(manilaDateHourToUtc(v, 12));
              goToWeek(week);
              setActiveDay(Math.max(0, weekDates(week).indexOf(v)));
            }}
          />
        </label>
      </div>

      {/* Mobile: one day at a time */}
      <div role="group" aria-label="Day" className="grid auto-cols-fr grid-flow-col gap-1.5 md:hidden">
        {strip.map((d) => (
          <button
            key={d}
            type="button"
            aria-pressed={d === shownDate}
            onClick={() => showDay(d)}
            className={cn(
              "flex min-h-14 max-w-24 flex-col items-center justify-center rounded-xl text-sm font-medium",
              d === shownDate ? "bg-primary text-on-primary" : "bg-surface text-text ring-1 ring-inset ring-border",
            )}
          >
            <span>{d === today ? "Today" : WEEKDAY_SHORT[weekdayOfDateString(d)]}</span>
            <span className="text-base">{Number(d.slice(8))}</span>
          </button>
        ))}
      </div>

      {loadError && (
        <Alert tone="error">
          <p>{loadError}</p>
          <Button variant="secondary" className="mt-2" onClick={() => setReloadKey((k) => k + 1)}>
            Try again
          </Button>
        </Alert>
      )}

      {/* Phones scroll the page; only wide screens scroll the grid itself. */}
      <div
        ref={scrollRef}
        className="relative rounded-card border border-border bg-surface md:max-h-[max(30rem,70vh)] md:overflow-y-auto"
        aria-busy={!cells && !loadError}
      >
        <div role="grid" aria-label={`${props.courtName} schedule, ${weekLabel}`} className="min-w-0 py-1 max-md:grid max-md:grid-cols-3 max-md:gap-x-1.5 max-md:px-2 md:pt-0">
          <div
            ref={headRef}
            role="row"
            className="sticky top-0 z-10 hidden grid-cols-[3.5rem_repeat(7,minmax(0,1fr))] gap-1 border-b border-border bg-surface px-2 py-2 md:grid"
          >
            <span role="columnheader">
              <span className="sr-only">Time</span>
            </span>
            {dates.map((d) => (
              <span
                key={d}
                role="columnheader"
                className={cn("text-center text-xs font-semibold", d === today ? "text-primary" : "text-muted")}
              >
                {WEEKDAY_SHORT[weekdayOfDateString(d)]} {Number(d.slice(8))}
                {d === today && <span className="sr-only"> (today)</span>}
              </span>
            ))}
          </div>

          {dayOver && <p className="col-span-3 px-2 py-3 text-sm text-muted md:hidden">No more hours today. Pick another day.</p>}

          {hours.map((hour) => (
            <div key={hour} role="row" data-hour={hour} className={cn(rowClass, isPast(activeDay * 24 + hour) && "max-md:hidden")}>
              <span role="rowheader" className="flex items-center justify-center text-xs font-medium text-muted md:justify-start">
                {hour12(hour)}
              </span>
              {dates.map((d, dayIdx) => renderCell(dayIdx * 24 + hour, dayIdx !== activeDay && "hidden md:flex"))}
            </div>
          ))}

          {spill.length > 0 && (
            <>
              <p className="col-span-3 px-2 pb-1 pt-3 text-xs font-semibold text-muted md:hidden">
                After midnight · {WEEKDAY_SHORT[weekdayOfDateString(dates[activeDay + 1])]} {Number(dates[activeDay + 1].slice(8))}
              </p>
              {spill.map((index) => (
                <div key={index} role="row" className={cn(rowClass, "md:hidden")}>
                  <span role="rowheader" className="flex items-center justify-center text-xs font-medium text-muted">
                    {hour12(index % 24)}
                  </span>
                  {renderCell(index, false)}
                </div>
              ))}
            </>
          )}
        </div>
      </div>

      {cells && <Legend cells={cells} />}

      {/* Always mounted, so screen readers hear the first change too. */}
      <p className="sr-only" aria-live="polite">
        {[message, sel && timeLabel ? `${timeLabel}, ${hoursLabel(sel.count)}, ${peso(total)}` : null].filter(Boolean).join(" ")}
      </p>

      {/* Selection bar: sticky above the mobile tab bar */}
      {(sel || message) && (
        <div className="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 md:bottom-4">
          <div className="space-y-2 rounded-card border border-primary/30 bg-surface p-3 shadow-lg">
            {message && (
              <p className="flex items-start gap-2 rounded-xl bg-pending-soft px-3 py-2 text-sm text-pending">
                <Icon name="info" className="mt-0.5 h-4 w-4 shrink-0" />
                <span className="min-w-0 flex-1">{message}</span>
                {sel && justIndex !== undefined && (
                  <button
                    type="button"
                    className="-my-2 min-h-11 shrink-0 px-1 font-semibold underline"
                    onClick={() => {
                      setSelection({ start: justIndex, count: 1 });
                      setFocusIndex(justIndex);
                      setNotice(null);
                    }}
                  >
                    Just {hour12(justIndex % 24)}
                  </button>
                )}
              </p>
            )}
            {sel && (
              <div>
                <div className="flex items-center gap-2">
                  <p className="min-w-0 flex-1 text-sm font-semibold">{timeLabel}</p>
                  <Button
                    variant="ghost"
                    className="min-w-11 px-2"
                    aria-label="Clear picked hours"
                    onClick={() => {
                      setSelection(null);
                      setNotice(null);
                    }}
                  >
                    <Icon name="x" />
                  </Button>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <p className="min-w-0 text-xs text-muted">
                    {hoursLabel(sel.count)} · <span className="font-semibold text-text">{peso(total)}</span>
                    {signedIn === false && <span className="block">Not held until you book</span>}
                  </p>
                  {signedIn === false ? (
                    // A client-side link, so the login dialog opens over the calendar.
                    <LinkButton href={`/login?next=${encodeURIComponent(loginNext)}`} scroll={false} className="shrink-0 px-4">
                      Log in or sign up
                    </LinkButton>
                  ) : (
                    <Button className="shrink-0 px-4" onClick={() => setSheet({ startsAt: selStart!.slotStart, hours: sel.count })}>
                      Review booking
                    </Button>
                  )}
                </div>
                <p className="mt-1 text-xs text-muted">Pay after you play. The venue has 5 minutes to answer, or it&apos;s confirmed automatically.</p>
              </div>
            )}
          </div>
        </div>
      )}

      {sheet && (
        <BookingSheet
          courtId={courtId}
          courtName={props.courtName}
          venueName={props.venueName}
          startsAt={sheet.startsAt}
          hours={sheet.hours}
          cutoffHours={props.cutoffHours}
          policyNote={props.policyNote}
          contactNumber={props.contactNumber}
          returnPath={props.returnPath}
          gone={lostSelection}
          onClose={(reason) => {
            setSheet(null);
            if (reason === "taken" || lostSelection) {
              setSelection(null);
              setReloadKey((k) => k + 1);
            }
          }}
        />
      )}
    </section>
  );
}

/** Only the states this week actually shows. */
function Legend({ cells }: { cells: WeekCell[] }) {
  const has = (state: CellState) => cells.some((c) => c.state === state);
  const all: Array<{ state: CellState; text: string; label: string }> = [
    { state: "available", text: "₱", label: "Price: free to book" },
    { state: "pending", text: "Held", label: "Waiting for the venue" },
    { state: "open_play", text: "Join", label: "Open Play (spots left)" },
    { state: "booked", text: "Booked", label: "Booked" },
    { state: "closed", text: "Closed", label: "Closed by the venue" },
    { state: "outside", text: "—", label: "Outside opening hours" },
    { state: "unavailable", text: "Not yet", label: "Not open for booking yet" },
  ];
  const items = all.filter((i) => has(i.state));
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-text" aria-label="Legend">
      {items.map((i) => (
        <li key={i.state} className="flex items-center gap-2">
          <span aria-hidden="true" className={cn("inline-flex h-6 min-w-10 items-center justify-center rounded-md px-1.5 font-semibold", CELL_STYLES[i.state])}>
            {i.text}
          </span>
          {i.label}
        </li>
      ))}
    </ul>
  );
}
