"use client";

import Form from "next/form";
import Link from "next/link";
import type { ReactNode } from "react";
import { Icon, type IconName } from "@/components/layout/Icon";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Select";
import { dateFiltersFor, type DateFilter } from "@/lib/owner/booking-list";

function IconField({ icon, className, children }: { icon: IconName; className: string; children: ReactNode }) {
  return (
    <div className={`relative ${className}`}>
      <Icon name={icon} className="pointer-events-none absolute left-4 top-1/2 z-10 h-5 w-5 -translate-y-1/2 text-muted" />
      {children}
    </div>
  );
}

/** Search, and dropdowns that apply as soon as they change. */
export function BookingFilters({
  tab,
  q,
  date,
  court,
  due,
  courts,
}: {
  tab: string;
  q: string;
  date: DateFilter;
  court: string;
  /** Past tab: only bookings whose money isn't recorded. */
  due: boolean;
  courts: Array<{ id: string; label: string }>;
}) {
  const submit = (e: { currentTarget: HTMLSelectElement }) => e.currentTarget.form?.requestSubmit();

  const filtered = !!(q || court || due || date !== "all");

  return (
    // The key resets the fields when the address changes, e.g. on another tab.
    <Form key={`${tab}|${q}|${date}|${court}|${due}`} action="/owner/bookings" scroll={false} className="flex flex-1 basis-full flex-wrap gap-3 sm:basis-0 sm:gap-4">
      {tab !== "requests" && <input type="hidden" name="tab" value={tab} />}
      <div className="flex w-full gap-2 sm:w-auto sm:min-w-64 sm:flex-[2]">
      <IconField icon="search" className="min-w-0 flex-1">
        <input
          type="search"
          name="q"
          defaultValue={q}
          aria-label="Search by name or court"
          placeholder="Search by name or court"
          className="min-h-12 w-full rounded-xl border border-border bg-surface pl-12 pr-3 text-sm placeholder:text-muted"
        />
      </IconField>
        <Button type="submit" variant="secondary" className="min-h-12">
          Search
        </Button>
      </div>
      <IconField icon="calendar" className="min-w-40 flex-1 sm:min-w-48">
        <Select name="date" aria-label="Dates" defaultValue={date} onChange={submit} className="min-h-12 pl-12">
          {dateFiltersFor(tab).map((f) => (
            <option key={f.id} value={f.id}>
              {f.label}
            </option>
          ))}
        </Select>
      </IconField>
      <IconField icon="court" className="min-w-40 flex-1 sm:min-w-48">
        <Select name="court" aria-label="Court" defaultValue={court} onChange={submit} className="min-h-12 pl-12">
          <option value="">All courts</option>
          {courts.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </Select>
      </IconField>
      {tab === "past" && (
        <IconField icon="wallet" className="min-w-40 flex-1 sm:min-w-48">
          <Select name="pay" aria-label="Payment" defaultValue={due ? "due" : ""} onChange={submit} className="min-h-12 pl-12">
            <option value="">Any payment</option>
            <option value="due">Needs payment</option>
          </Select>
        </IconField>
      )}
      {filtered && (
        <Link
          href={tab === "requests" ? "/owner/bookings" : `/owner/bookings?tab=${tab}`}
          scroll={false}
          className="inline-flex min-h-12 items-center px-2 text-sm font-semibold text-primary underline underline-offset-4"
        >
          Clear filters
        </Link>
      )}
    </Form>
  );
}
