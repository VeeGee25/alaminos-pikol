"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Icon } from "@/components/layout/Icon";
import { cn } from "@/lib/cn";

const HOURS = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];

/**
 * Start-time picker split in two columns: the hour (12–11) and AM / PM.
 * Renders a hidden input (0–23) so the surrounding GET form submits `name=value`.
 */
export function TimeSelect({ id, name, defaultValue }: { id: string; name: string; defaultValue: number }) {
  const [value, setValue] = useState(defaultValue);
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const listId = useId();

  const pm = value >= 12;
  const h12 = value % 12 === 0 ? 12 : value % 12;
  const to24 = (hour: number, isPm: boolean) => (hour % 12) + (isPm ? 12 : 0);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const cell = (on: boolean) =>
    cn(
      "flex min-h-10 w-full items-center justify-center rounded-lg px-3 text-sm font-semibold transition-colors",
      on ? "bg-primary text-on-primary" : "text-text hover:bg-primary-light",
    );

  return (
    <div ref={rootRef} className="relative">
      <input type="hidden" name={name} value={value} />
      <button
        id={id}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((o) => !o)}
        className="relative flex min-h-11 w-full items-center rounded-xl border border-border bg-surface pl-3 pr-8 text-left text-sm text-text"
      >
        {h12}:00 {pm ? "PM" : "AM"}
        <Icon name="chevronDown" className={cn("pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted transition-transform", open && "rotate-180")} />
      </button>

      {open && (
        <div id={listId} role="dialog" aria-label="Start time" className="absolute left-0 top-full z-20 mt-2 flex w-full min-w-56 gap-2 rounded-2xl border border-border bg-surface p-2 shadow-xl shadow-black/20">
          <div role="group" aria-label="Hour" className="grid max-h-64 flex-1 grid-cols-1 gap-1 overflow-y-auto">
            {HOURS.map((h) => (
              <button key={h} type="button" aria-pressed={h === h12} onClick={() => setValue(to24(h, pm))} className={cell(h === h12)}>
                {h}:00
              </button>
            ))}
          </div>
          <div role="group" aria-label="AM or PM" className="flex w-20 flex-col gap-1 border-l border-border pl-2">
            {(["AM", "PM"] as const).map((half) => {
              const isPm = half === "PM";
              return (
                <button key={half} type="button" aria-pressed={isPm === pm} onClick={() => setValue(to24(h12, isPm))} className={cell(isPm === pm)}>
                  {half}
                </button>
              );
            })}
            <button type="button" onClick={() => setOpen(false)} className="mt-auto rounded-lg px-3 py-2 text-sm font-bold text-primary hover:bg-primary-light">
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
