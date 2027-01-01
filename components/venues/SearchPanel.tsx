"use client";

import Form from "next/form";
import Link from "next/link";
import { useState } from "react";
import { useFormStatus } from "react-dom";
import { Icon } from "@/components/layout/Icon";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { Select } from "@/components/ui/Select";
import { hoursLabel } from "@/lib/bookings/status";
import { cn } from "@/lib/cn";
import { hour12, peso } from "@/lib/schedule";
import { MAX_SEARCH_HOURS, searchHref, type SearchParams } from "@/lib/search";
import { addDaysToDateString, formatManila, manilaDateHourToUtc, weekdayOfDateString } from "@/lib/time";

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" className="w-full shrink-0 sm:w-auto" disabled={pending}>
      <Icon name="search" className="h-4 w-4" />
      {pending ? "Checking free courts…" : "Find a court"}
    </Button>
  );
}

/** Today, tomorrow and the coming weekend. */
function quickDates(today: string, openThrough: string | null) {
  const days = [
    { date: today, label: "Today" },
    { date: addDaysToDateString(today, 1), label: "Tomorrow" },
  ];
  for (let i = 2; i <= 6 && days.length < 4; i++) {
    const date = addDaysToDateString(today, i);
    const weekday = weekdayOfDateString(date);
    if (weekday === 6) days.push({ date, label: "Saturday" });
    if (weekday === 0) days.push({ date, label: "Sunday" });
  }
  return days.filter((d) => !openThrough || d.date <= openThrough);
}

export function SearchPanel({
  p,
  explicit,
  today,
  nowHour,
  openThrough,
  venueName,
}: {
  p: SearchParams;
  /** The visitor searched, rather than just opening the page. */
  explicit: boolean;
  today: string;
  /** The Manila hour now; today's hours up to it have started. */
  nowHour: number;
  openThrough: string | null;
  /** Set when results are limited to one venue. */
  venueName: string | null;
}) {
  const [date, setDate] = useState(p.date);
  const [start, setStart] = useState(p.start);
  // On phones a finished search folds away, so the results are on screen.
  const [editing, setEditing] = useState(false);
  const folded = explicit && !editing;
  const started = (d: string, h: number) => d === today && h <= nowHour;

  const filters = [
    p.venue && { label: `Only ${venueName ?? "one venue"}`, without: { ...p, venue: null } },
    p.setting !== "any" && {
      label: p.setting === "indoor" ? "Indoor only" : "Outdoor only",
      without: { ...p, setting: "any" as const },
    },
    p.lights && { label: "With lights", without: { ...p, lights: false } },
    p.max !== null && { label: `Up to ${peso(p.max)}`, without: { ...p, max: null } },
  ].filter((f): f is { label: string; without: SearchParams } => !!f);

  return (
    <div className="space-y-3">
      {explicit && (
        <button
          type="button"
          aria-expanded={editing}
          aria-controls="search-fields"
          onClick={() => setEditing((e) => !e)}
          className="flex min-h-12 w-full items-center justify-between gap-3 rounded-xl border border-border bg-surface px-4 text-left text-sm md:hidden"
        >
          <span className="font-semibold">
            {formatManila(manilaDateHourToUtc(p.date, 12), "EEE, MMM d")} · {hour12(p.start)} · {hoursLabel(p.hours)}
          </span>
          <span className="font-semibold text-primary underline underline-offset-2">{editing ? "Close" : "Change"}</span>
        </button>
      )}

      <div id="search-fields" className={cn("space-y-3", folded && "max-md:hidden")}>
        <Form
          action="/search"
          aria-label="Search courts"
          className="flex flex-col gap-3 rounded-card border border-border bg-surface p-4 sm:flex-row sm:items-end md:p-5"
        >
          {p.venue && <input type="hidden" name="venue" value={p.venue} />}
          {p.setting !== "any" && <input type="hidden" name="setting" value={p.setting} />}
          {p.lights && <input type="hidden" name="lights" value="1" />}
          {p.max !== null && <input type="hidden" name="max" value={p.max} />}
          {p.sort !== "price" && <input type="hidden" name="sort" value={p.sort} />}
          <div className="grid flex-1 grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="col-span-2 sm:col-span-1">
              <Label htmlFor="s-date" className="text-xs">
                Date
              </Label>
              <Input
                id="s-date"
                name="date"
                type="date"
                min={today}
                max={openThrough && openThrough >= today ? openThrough : undefined}
                value={date}
                onChange={(e) => {
                  setDate(e.target.value);
                  if (started(e.target.value, start)) setStart(Math.min(nowHour + 1, 23));
                }}
                required
              />
            </div>
            <div>
              <Label htmlFor="s-start" className="text-xs">
                Start time
              </Label>
              <Select id="s-start" name="start" value={start} onChange={(e) => setStart(Number(e.target.value))}>
                {Array.from({ length: 24 }, (_, h) => (
                  <option key={h} value={h} disabled={started(date, h)}>
                    {hour12(h)}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label htmlFor="s-hours" className="text-xs">
                How long
              </Label>
              <Select id="s-hours" name="hours" defaultValue={p.hours}>
                {Array.from({ length: MAX_SEARCH_HOURS }, (_, i) => (
                  <option key={i} value={i + 1}>
                    {hoursLabel(i + 1)}
                  </option>
                ))}
              </Select>
            </div>
          </div>
          <SubmitButton />
        </Form>

        <ul className="flex flex-wrap gap-2" aria-label="Quick dates">
          {quickDates(today, openThrough).map((d) => {
            const on = d.date === p.date;
            const hour = started(d.date, p.start) ? Math.min(nowHour + 1, 23) : p.start;
            return (
              <li key={d.date}>
                <Link
                  href={searchHref({ ...p, date: d.date, start: hour })}
                  aria-current={on ? "date" : undefined}
                  className={cn(
                    "inline-flex min-h-11 items-center rounded-full px-4 text-sm font-semibold ring-1 ring-inset",
                    on ? "bg-primary text-on-primary ring-primary" : "bg-surface ring-border hover:bg-primary-light",
                  )}
                >
                  {d.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </div>

      {filters.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label="Filters">
          {filters.map((f) => (
            <li key={f.label}>
              <Link
                href={searchHref(f.without)}
                aria-label={`Remove filter: ${f.label}`}
                className="inline-flex min-h-11 items-center gap-2 rounded-full bg-primary-light px-4 text-sm font-semibold"
              >
                {f.label}
                <Icon name="x" className="h-4 w-4" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
