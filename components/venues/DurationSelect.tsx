"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Icon } from "@/components/layout/Icon";
import { cn } from "@/lib/cn";

/**
 * "How long" picker styled like TimeSelect: a themed popover list with the
 * current choice highlighted. Renders a hidden input so the GET form submits
 * `name=value`.
 */
export function DurationSelect({
  id,
  name,
  options,
  defaultValue,
}: {
  id: string;
  name: string;
  options: { value: number; label: string }[];
  defaultValue: number;
}) {
  const [value, setValue] = useState(defaultValue);
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const listId = useId();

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

  const selected = options.find((o) => o.value === value) ?? options[0];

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
        {selected.label}
        <Icon name="chevronDown" className={cn("pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted transition-transform", open && "rotate-180")} />
      </button>

      {open && (
        <div id={listId} role="dialog" aria-label="How long" className="absolute left-0 top-full z-20 mt-2 w-full min-w-44 rounded-2xl border border-border bg-surface p-2 shadow-xl shadow-black/20">
          <div role="group" className="grid max-h-64 grid-cols-1 gap-1 overflow-y-auto">
            {options.map((o) => {
              const on = o.value === value;
              return (
                <button
                  key={o.value}
                  type="button"
                  aria-pressed={on}
                  onClick={() => {
                    setValue(o.value);
                    setOpen(false);
                  }}
                  className={cn(
                    "flex min-h-10 w-full items-center justify-center rounded-lg px-3 text-sm font-semibold transition-colors",
                    on ? "bg-primary text-on-primary" : "text-text hover:bg-primary-light",
                  )}
                >
                  {o.label}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
