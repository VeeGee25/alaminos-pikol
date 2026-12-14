"use client";

import { useEffect, useState } from "react";
import { Icon } from "@/components/layout/Icon";
import { Button } from "@/components/ui/Button";

/**
 * Saves every section the owner has touched. Forms opt in with a
 * `data-venue-save` wrapper; the schedule editor marks its own save button
 * with `data-schedule-save`, which is disabled until there's something to save.
 */
export function SaveChangesButton() {
  const [note, setNote] = useState("");

  useEffect(() => {
    function mark(e: Event) {
      const target = e.target as Element;
      if (e.type === "click" && !target.closest('button[type="button"], .leaflet-container')) return;
      target.closest("[data-venue-save]")?.querySelector("form")?.setAttribute("data-dirty", "");
    }
    // A submitted form (by its own button or ours) no longer has pending edits.
    const clear = (e: Event) => (e.target as Element).removeAttribute("data-dirty");
    const events = ["input", "change", "click"] as const;
    events.forEach((type) => document.addEventListener(type, mark, true));
    document.addEventListener("submit", clear, true);
    return () => {
      events.forEach((type) => document.removeEventListener(type, mark, true));
      document.removeEventListener("submit", clear, true);
    };
  }, []);

  function saveAll() {
    const forms = document.querySelectorAll<HTMLFormElement>("[data-venue-save] form[data-dirty]");
    const schedule = document.querySelector<HTMLButtonElement>("[data-schedule-save]:not(:disabled)");
    forms.forEach((f) => f.requestSubmit());
    schedule?.click();
    setNote(forms.length || schedule ? "Saving… check each section for the result." : "No changes to save.");
  }

  return (
    <>
      <span role="status" className="text-sm text-muted">
        {note}
      </span>
      <Button onClick={saveAll}>
        <Icon name="check" className="h-4 w-4" />
        Save changes
      </Button>
    </>
  );
}
