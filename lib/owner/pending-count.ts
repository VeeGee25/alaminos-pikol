"use client";

import { useSyncExternalStore } from "react";

/** The number of waiting requests, shared by the request bar and the phone tab bar. */
let count = 0;
const listeners = new Set<() => void>();

export function setPendingCount(next: number) {
  if (next === count) return;
  count = next;
  listeners.forEach((l) => l());
}

export function usePendingCount(): number {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => count,
    () => 0,
  );
}
