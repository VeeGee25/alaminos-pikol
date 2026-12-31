"use client";

import { useEffect, useRef } from "react";

/** Opens a schedule grid at the current hour rather than the first one. */
export function ScrollToNow() {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const box = ref.current?.parentElement;
    const now = box?.querySelector<HTMLElement>("[data-now]");
    if (!box || !now) return;
    // Leave the header row and the hour before in view.
    box.scrollTop += now.getBoundingClientRect().top - box.getBoundingClientRect().top - 2 * now.offsetHeight;
  }, []);
  return <span ref={ref} hidden />;
}
