"use client";

import Form from "next/form";
import type { ReactNode } from "react";
import { Icon, type IconName } from "@/components/layout/Icon";
import { Select } from "@/components/ui/Select";
import { DATE_FILTERS, type DateFilter } from "@/lib/owner/booking-list";

function IconField({ icon, className, children }: { icon: IconName; className: string; children: ReactNode }) {
  return (
    <div className={`relative ${className}`}>
      <Icon name={icon} className="pointer-events-none absolute left-4 top-1/2 z-10 h-5 w-5 -translate-y-1/2 text-muted" />
      {children}
    </div>
  );
}

/** Search (submit with Enter) and two dropdowns that apply as soon as they change. */
export function BookingFilters({
  tab,
  q,
  date,
  court,
  courts,
}: {
  tab: string;
  q: string;
  date: DateFilter;
  court: string;
  courts: Array<{ id: string; label: string }>;
}) {
  const submit = (e: { currentTarget: HTMLSelectElement }) => e.currentTarget.form?.requestSubmit();

  return (
    // The key resets the fields when the address changes, e.g. on another tab.
    <Form key={`${tab}|${q}|${date}|${court}`} action="/owner/bookings" scroll={false} className="flex flex-1 flex-wrap gap-4">
      {tab !== "requests" && <input type="hidden" name="tab" value={tab} />}
      <IconField icon="search" className="min-w-64 flex-[2]">
        <input
          type="search"
          name="q"
          defaultValue={q}
          aria-label="Search by name, court, or booking ID"
          placeholder="Search by name, court, or booking ID"
          className="min-h-12 w-full rounded-xl border border-border bg-surface pl-12 pr-3 text-sm placeholder:text-muted"
        />
      </IconField>
      <IconField icon="calendar" className="min-w-48 flex-1">
        <Select name="date" aria-label="Dates" defaultValue={date} onChange={submit} className="min-h-12 pl-12">
          {DATE_FILTERS.map((f) => (
            <option key={f.id} value={f.id}>
              {f.label}
            </option>
          ))}
        </Select>
      </IconField>
      <IconField icon="court" className="min-w-48 flex-1">
        <Select name="court" aria-label="Court" defaultValue={court} onChange={submit} className="min-h-12 pl-12">
          <option value="">All courts</option>
          {courts.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </Select>
      </IconField>
    </Form>
  );
}
