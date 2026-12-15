"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { Icon, type IconName } from "@/components/layout/Icon";
import { Select } from "@/components/ui/Select";
import { cn } from "@/lib/cn";

export type ListParams = Record<string, string>;

export interface ListFilter {
  name: string;
  label: string;
  icon: IconName;
  /** The value meaning "no filter", left out of the address. */
  none: string;
  options: Array<[value: string, text: string]>;
}

function listHref(path: string, params: ListParams, filters: ListFilter[], page = 1) {
  const query = new URLSearchParams(
    Object.entries(params).filter(([name, value]) => value && value !== filters.find((f) => f.name === name)?.none),
  );
  if (page > 1) query.set("page", String(page));
  return query.size ? `${path}?${query}` : path;
}

const arrow = "grid h-11 w-11 place-items-center rounded-xl border border-border bg-surface";

/** Search and dropdown filters (applied as they change) with the page controls, for admin lists. */
export function ListToolbar({
  path,
  params,
  filters,
  searchLabel,
  placeholder,
  page,
  pageSize,
  total,
  noun,
}: {
  path: string;
  /** The current search (`q`) and filter values. */
  params: ListParams;
  filters: ListFilter[];
  searchLabel: string;
  placeholder: string;
  page: number;
  pageSize: number;
  total: number;
  noun: [one: string, many: string];
}) {
  const router = useRouter();
  const search = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  // Follow the address bar (Back, sidebar link) without overwriting what is being typed.
  useEffect(() => {
    if (search.current && document.activeElement !== search.current) search.current.value = params.q;
  }, [params.q]);
  useEffect(() => () => clearTimeout(timer.current), []);

  const apply = (change: ListParams) => {
    clearTimeout(timer.current);
    const next = { ...params, q: search.current?.value.trim() ?? "", ...change };
    router.replace(listHref(path, next, filters), { scroll: false });
  };

  const first = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const last = Math.min(page * pageSize, total);
  const pageLink = (to: number, icon: IconName, label: string, enabled: boolean) =>
    enabled ? (
      <Link href={listHref(path, params, filters, to)} aria-label={label} className={cn(arrow, "hover:bg-primary-light")}>
        <Icon name={icon} />
      </Link>
    ) : (
      <span aria-hidden="true" className={cn(arrow, "opacity-40")}>
        <Icon name={icon} />
      </span>
    );

  return (
    <div className="flex flex-wrap items-center gap-3">
      <div role="search" className="relative w-full sm:w-80">
        <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" />
        <input
          ref={search}
          type="search"
          aria-label={searchLabel}
          placeholder={placeholder}
          defaultValue={params.q}
          onChange={() => {
            clearTimeout(timer.current);
            timer.current = setTimeout(() => apply({}), 300);
          }}
          className="min-h-11 w-full rounded-xl border border-border bg-surface pl-10 pr-3 text-sm placeholder:text-muted"
        />
      </div>
      {filters.map((f) => (
        <div key={f.name} className="relative min-w-44 flex-1 sm:flex-none">
          <Icon name={f.icon} className="pointer-events-none absolute left-3 top-1/2 z-10 h-5 w-5 -translate-y-1/2 text-muted" />
          <Select
            key={params[f.name]}
            aria-label={f.label}
            defaultValue={params[f.name]}
            className="pl-10"
            onChange={(e) => apply({ [f.name]: e.target.value })}
          >
            {f.options.map(([value, text]) => (
              <option key={value} value={value}>
                {text}
              </option>
            ))}
          </Select>
        </div>
      ))}
      <div className="ml-auto flex items-center gap-2">
        <p className="text-sm text-muted tabular-nums">
          {first}–{last} of {total} {noun[total === 1 ? 0 : 1]}
        </p>
        {pageLink(page - 1, "chevronLeft", "Previous page", page > 1)}
        {pageLink(page + 1, "chevronRight", "Next page", last < total)}
      </div>
    </div>
  );
}
