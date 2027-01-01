"use client";

import { useEffect, useRef } from "react";
import type { FormState } from "@/lib/auth/actions";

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
    document.addEventListener("click", onLink, true);
    window.addEventListener("beforeunload", onUnload);
    return () => {
      events.forEach((type) => document.removeEventListener(type, mark, true));
      document.removeEventListener("click", onLink, true);
      window.removeEventListener("beforeunload", onUnload);
    };
  }, []);

  return null;
}

/** Inside a guarded form: its edits stop being pending once a save succeeds, not when it is sent. */
export function MarkSaved({ state }: { state: FormState }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (state.message) ref.current?.closest("form")?.removeAttribute("data-dirty");
  }, [state]);
  return <span ref={ref} hidden />;
}
