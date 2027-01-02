"use client";

import { useId, useRef } from "react";
import { Icon } from "@/components/layout/Icon";
import { cn } from "@/lib/cn";
import type { FeaturedCourts } from "@/lib/home/queries";

type Court = FeaturedCourts["courts"][number];

/**
 * Picks a venue and court: a sheet from the bottom on phones, a centred box on
 * larger screens. Used instead of a <select>, whose phone picker can't be styled.
 */
export function CourtPicker({ courts, value, onChange }: { courts: Court[]; value: string; onChange: (id: string) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const current = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const labelId = useId();
  const valueId = useId();
  const selected = courts.find((c) => c.id === value) ?? courts[0];
  // Venues in order, each with its courts. Not Map.groupBy: older phones lack it.
  const venues = new Map<string, Court[]>();
  for (const c of courts) venues.set(c.venueSlug, [...(venues.get(c.venueSlug) ?? []), c]);
  const groups = [...venues.values()];

  return (
    <>
      <span id={labelId} className="text-xs font-semibold uppercase tracking-wide text-white">
        Venue and court
      </span>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-labelledby={`${labelId} ${valueId}`}
        onClick={() => {
          dialog.current?.showModal();
          current.current?.focus();
        }}
        className="mt-1 flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-xl bg-surface px-3 py-2 text-left font-semibold text-text"
      >
        <span id={valueId} className="min-w-0 flex-1">
          {selected.venueName} · {selected.name}
        </span>
        <Icon name="chevronDown" className="h-4 w-4 shrink-0 text-muted" />
      </button>

      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        // Only the backdrop is the dialog itself: everything else is inside the box below.
        onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
        className="m-0 mt-auto max-h-[85dvh] w-full max-w-none overflow-hidden rounded-t-card bg-surface p-0 text-text shadow-lg backdrop:bg-text/40 md:m-auto md:max-w-md md:rounded-card"
      >
        <div className="flex max-h-[85dvh] flex-col">
          <div className="flex items-center justify-between gap-2 border-b border-border py-2 pl-5 pr-3">
            <h2 id={titleId} className="text-lg font-bold">
              Choose a court
            </h2>
            <button
              type="button"
              aria-label="Close"
              onClick={() => dialog.current?.close()}
              className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl text-muted hover:bg-primary-light"
            >
              <Icon name="x" />
            </button>
          </div>
          <div className="min-h-0 space-y-4 overflow-y-auto overscroll-contain p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
            {groups.map((items) => (
              <div key={items[0].venueSlug} role="group" aria-label={items[0].venueName}>
                <p aria-hidden="true" className="px-2 pb-1.5 text-xs font-semibold uppercase tracking-wide text-muted">
                  {items[0].venueName}
                </p>
                <div className="space-y-2">
                  {items.map((c) => {
                    const active = c.id === selected.id;
                    return (
                      <button
                        key={c.id}
                        ref={active ? current : undefined}
                        type="button"
                        aria-current={active || undefined}
                        onClick={() => {
                          dialog.current?.close();
                          if (!active) onChange(c.id);
                        }}
                        className={cn(
                          "flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-xl border px-4 py-2 text-left",
                          active ? "border-primary bg-primary-light" : "border-border hover:bg-primary-light",
                        )}
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block font-semibold">{c.name}</span>
                          <span className="block text-sm text-muted">
                            {c.isIndoor ? "Indoor" : "Outdoor"}
                            {c.hasLights && " · Lights"}
                          </span>
                        </span>
                        {active && <Icon name="check" className="h-5 w-5 shrink-0 text-primary" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      </dialog>
    </>
  );
}
