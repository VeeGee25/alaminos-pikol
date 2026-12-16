"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Icon, type IconName } from "@/components/layout/Icon";
import { cn } from "@/lib/cn";

export interface HeroDropdownOption {
  value: string;
  label: string;
}

/**
 * A styled replacement for <select> (the native popup can't be themed). Renders
 * a hidden input so the surrounding GET form still submits `name=value`.
 * The list opens upward because the search bar sits at the bottom of the hero.
 */
export function HeroDropdown({
  name,
  label,
  icon,
  options,
  defaultValue,
  className,
  twoColumn = false,
}: {
  name: string;
  label: string;
  icon: IconName;
  options: HeroDropdownOption[];
  defaultValue: string;
  className?: string;
  /** Options are whole hours 0–23: show the hour (12–11) and AM/PM as two columns. */
  twoColumn?: boolean;
}) {
  const [value, setValue] = useState(defaultValue);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const listId = useId();

  const selectedIndex = Math.max(0, options.findIndex((o) => o.value === value));
  const selected = options[selectedIndex];
  const hour = Number(value);
  const pm = hour >= 12;
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  const cell = (on: boolean) =>
    cn(
      "flex min-h-10 w-full items-center justify-center rounded-lg px-3 text-sm font-semibold transition-colors",
      on ? "bg-primary text-on-primary" : "text-text hover:bg-primary-light",
    );

  const openList = () => {
    setActive(selectedIndex);
    setOpen(true);
  };
  const choose = (i: number) => {
    setValue(options[i].value);
    setOpen(false);
    rootRef.current?.querySelector("button")?.focus();
  };

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);

  // Keep the active option in view.
  useEffect(() => {
    if (!open) return;
    listRef.current?.children[active]?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      if (open) e.preventDefault();
      setOpen(false);
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (twoColumn) return;
      if (!open) return openList();
      const d = e.key === "ArrowDown" ? 1 : -1;
      setActive((a) => Math.min(options.length - 1, Math.max(0, a + d)));
    } else if (e.key === "Home" || e.key === "End") {
      if (!open) return;
      e.preventDefault();
      setActive(e.key === "Home" ? 0 : options.length - 1);
    } else if ((e.key === "Enter" || e.key === " ") && open && !twoColumn) {
      e.preventDefault();
      choose(active);
    }
  };

  return (
    <div ref={rootRef} className={cn("relative", className)} onKeyDown={onKeyDown}>
      <input type="hidden" name={name} value={value} />
      <button
        type="button"
        role="combobox"
        aria-haspopup={twoColumn ? "dialog" : "listbox"}
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => (open ? setOpen(false) : openList())}
        className="flex w-full items-center gap-3 rounded-xl bg-background px-5 py-2.5 text-left ring-1 ring-inset ring-border/70 transition hover:ring-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary aria-expanded:ring-2 aria-expanded:ring-primary"
      >
        <Icon name={icon} className="h-6 w-6 shrink-0 text-primary" />
        <span className="min-w-0 flex-1">
          <span className="block text-[11px] font-bold uppercase tracking-wider text-muted">{label}</span>
          <span className="block truncate text-[15px] font-semibold leading-6 text-text">{selected.label}</span>
        </span>
        <Icon
          name="chevronDown"
          className={cn("h-4 w-4 shrink-0 text-muted transition-transform", open && "rotate-180")}
        />
      </button>

      {open && twoColumn && (
        <div
          id={listId}
          role="dialog"
          aria-label={label}
          className="absolute bottom-full left-0 z-20 mb-2 flex w-full min-w-56 gap-2 rounded-2xl border border-border bg-surface p-2 shadow-xl shadow-black/20"
        >
          <div role="group" aria-label="Hour" className="grid max-h-64 flex-1 grid-cols-1 gap-1 overflow-y-auto">
            {[12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((h) => (
              <button key={h} type="button" aria-pressed={h === h12} onClick={() => setValue(String(((h % 12) + (pm ? 12 : 0))))} className={cell(h === h12)}>
                {h}:00
              </button>
            ))}
          </div>
          <div role="group" aria-label="AM or PM" className="flex w-20 flex-col gap-1 border-l border-border pl-2">
            {(["AM", "PM"] as const).map((half) => {
              const isPm = half === "PM";
              return (
                <button key={half} type="button" aria-pressed={isPm === pm} onClick={() => setValue(String((h12 % 12) + (isPm ? 12 : 0)))} className={cell(isPm === pm)}>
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

      {open && !twoColumn && (
        <div
          id={listId}
          role="dialog"
          aria-label={label}
          className="absolute bottom-full left-0 z-20 mb-2 w-full min-w-44 rounded-2xl border border-border bg-surface p-2 shadow-xl shadow-black/20"
        >
          <ul ref={listRef} role="listbox" aria-label={label} className="grid max-h-64 grid-cols-1 gap-1 overflow-y-auto">
            {options.map((o, i) => (
              <li
                key={o.value}
                role="option"
                aria-selected={o.value === value}
                onPointerEnter={() => setActive(i)}
                onClick={() => choose(i)}
                className={cn(
                  "flex min-h-10 cursor-pointer items-center justify-center rounded-lg px-3 text-sm font-semibold transition-colors",
                  o.value === value ? "bg-primary text-on-primary" : cn("text-text", i === active && "bg-primary-light"),
                )}
              >
                {o.label}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
