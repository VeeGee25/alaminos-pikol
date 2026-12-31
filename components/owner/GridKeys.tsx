"use client";

import { useEffect, useRef } from "react";

const MOVES: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };

/**
 * One tab stop for the whole schedule: arrows move between hours and courts.
 * Cells carry data-cell="row-column"; without JavaScript they all stay tabbable.
 */
export function GridKeys() {
  const ref = useRef<HTMLSpanElement>(null);

  // Runs on every render, so cells that changed on a refresh are picked up.
  useEffect(() => {
    const box = ref.current?.parentElement;
    if (!box) return;
    const cells = () => [...box.querySelectorAll<HTMLElement>("[data-cell]")];
    const stop = (on: HTMLElement) => cells().forEach((c) => (c.tabIndex = c === on ? 0 : -1));
    const all = cells();
    const current = all.find((c) => c === document.activeElement) ?? all[0];
    if (current) stop(current);

    function key(e: KeyboardEvent) {
      const move = MOVES[e.key];
      const from = (e.target as HTMLElement).dataset.cell;
      if (!move || !from) return;
      e.preventDefault();
      let [row, column] = from.split("-").map(Number);
      // Skip over the later hours of a long booking, which are not stops.
      for (let i = 0; i < 24; i++) {
        row += move[0];
        column += move[1];
        const next = box!.querySelector<HTMLElement>(`[data-cell="${row}-${column}"]`);
        if (next) {
          stop(next);
          next.focus();
          return;
        }
      }
    }
    function focused(e: FocusEvent) {
      const t = e.target as HTMLElement;
      if (t.dataset.cell) stop(t);
    }
    box.addEventListener("keydown", key);
    box.addEventListener("focusin", focused);
    return () => {
      box.removeEventListener("keydown", key);
      box.removeEventListener("focusin", focused);
    };
  });

  return <span ref={ref} hidden />;
}
