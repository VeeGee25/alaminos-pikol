"use client";

import { useEffect } from "react";

/** Takes one-off flags out of the address, so a reload doesn't repeat their message. */
export function DropQueryParams({ names }: { names: string[] }) {
  const joined = names.join();
  useEffect(() => {
    const url = new URL(window.location.href);
    const had = joined.split(",").filter((name) => url.searchParams.has(name));
    if (had.length === 0) return;
    had.forEach((name) => url.searchParams.delete(name));
    window.history.replaceState(window.history.state, "", url);
  }, [joined]);
  return null;
}
