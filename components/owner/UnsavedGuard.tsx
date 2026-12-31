"use client";

import { useEffect } from "react";

const DIRTY = "[data-venue-save] form[data-dirty], [data-unsaved]";
const QUESTION = "You have unsaved changes. Leave without saving?";

/**
 * Each venue section saves itself. This marks the sections with edits (styled
 * in globals.css) and warns before they are lost. Forms opt in with a
 * `data-venue-save` wrapper; the schedule editor sets `data-unsaved` itself.
 */
export function UnsavedGuard() {
  useEffect(() => {
    function mark(e: Event) {
      const target = e.target as Element;
      if (e.type === "click" && !target.closest('button[type="button"], .leaflet-container')) return;
      target.closest("[data-venue-save]")?.querySelector("form")?.setAttribute("data-dirty", "");
    }
    // A submitted form no longer has pending edits.
    const clear = (e: Event) => (e.target as Element).removeAttribute("data-dirty");
    const onUnload = (e: BeforeUnloadEvent) => {
      if (document.querySelector(DIRTY)) e.preventDefault();
    };
    // Links inside the app don't unload the page, so ask for those too.
    const onLink = (e: MouseEvent) => {
      const link = (e.target as Element).closest("a[href]");
      if (!link || link.getAttribute("href")?.startsWith("#") || link.getAttribute("target") === "_blank") return;
      if (document.querySelector(DIRTY) && !window.confirm(QUESTION)) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    const events = ["input", "change", "click"] as const;
    events.forEach((type) => document.addEventListener(type, mark, true));
    document.addEventListener("submit", clear, true);
    document.addEventListener("click", onLink, true);
    window.addEventListener("beforeunload", onUnload);
    return () => {
      events.forEach((type) => document.removeEventListener(type, mark, true));
      document.removeEventListener("submit", clear, true);
      document.removeEventListener("click", onLink, true);
      window.removeEventListener("beforeunload", onUnload);
    };
  }, []);

  return null;
}
