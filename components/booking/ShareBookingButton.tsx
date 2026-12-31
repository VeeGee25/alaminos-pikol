"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/layout/Icon";

/** Sends the booking's details to teammates: the phone's share sheet, or the clipboard. */
export function ShareBookingButton({ text }: { text: string }) {
  const [note, setNote] = useState<string | null>(null);

  async function share() {
    try {
      if (navigator.share) {
        await navigator.share({ text });
        return;
      }
      await navigator.clipboard.writeText(text);
      setNote("Copied");
    } catch (e) {
      // Closing the share sheet isn't a failure.
      if (e instanceof Error && e.name === "AbortError") return;
      setNote("Couldn't share");
    }
  }

  return (
    <Button variant="secondary" onClick={share}>
      <Icon name="copy" className="h-4 w-4" />
      <span aria-live="polite">{note ?? "Share with teammates"}</span>
    </Button>
  );
}
