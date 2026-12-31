"use client";

import { useEffect, useRef } from "react";

/** Opens a schedule grid at the current hour and the chosen day rather than the first ones. */
export function ScrollToNow() {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const box = ref.current?.parentElement;
    if (!box) return;
    const edge = box.getBoundingClientRect();
    // Sideways: put the chosen day just right of the hour column.
    const day = box.querySelector<HTMLElement>("[data-focus]");
    const hours = box.querySelector<HTMLElement>('[role="columnheader"]');
    box.scrollLeft = day && hours ? box.scrollLeft + day.getBoundingClientRect().left - edge.left - hours.offsetWidth : 0;
    // Down: leave the header row and the hour before in view.
    const now = box.querySelector<HTMLElement>("[data-now]");
    if (now) box.scrollTop += now.getBoundingClientRect().top - edge.top - 2 * now.offsetHeight;
  }, []);
  return <span ref={ref} hidden />;
}
