"use client";

import { useEffect } from "react";

/** Drops one-time query parameters, so refreshing or sharing the link doesn't repeat them. */
export function ClearQuery({ keys }: { keys: string[] }) {
  useEffect(() => {
    const url = new URL(window.location.href);
    if (!keys.some((k) => url.searchParams.has(k))) return;
    for (const k of keys) url.searchParams.delete(k);
    window.history.replaceState(null, "", url);
  });
  return null;
}
