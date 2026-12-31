"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/layout/Icon";

/** Sends the booking's details to teammates: the phone's share sheet, or the clipboard. */
export function ShareBookingButton({ text, url }: { text: string; url?: string }) {
  const [note, setNote] = useState<string | null>(null);

  async function share() {
    try {
      if (navigator.share) {
        await navigator.share({ text, url });
        return;
      }
      await navigator.clipboard.writeText(url ? `${text} ${url}` : text);
      setNote("Copied");
      setTimeout(() => setNote(null), 2000);
    } catch (e) {
      // Closing the share sheet isn't a failure.
      if (e instanceof Error && e.name === "AbortError") return;
      setNote("Couldn't share");
    }
  }

  return (
    <Button variant="secondary" onClick={share}>
      <Icon name="share" className="h-4 w-4" />
      <span aria-live="polite">{note ?? "Share"}</span>
    </Button>
  );
}
