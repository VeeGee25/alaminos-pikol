"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/layout/Icon";

/** Sends the booking's details to teammates: the phone's share sheet, or the clipboard. */
export function ShareBookingButton({
  text,
  url: path,
  label = "Share",
  variant = "secondary",
}: {
  text: string;
  /** A full address, or a path on this site. */
  url?: string;
  label?: string;
  variant?: "primary" | "secondary" | "accent";
}) {
  const [note, setNote] = useState<string | null>(null);

  async function share() {
    const url = path ? new URL(path, window.location.href).href : undefined;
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
      setTimeout(() => setNote(null), 4000);
    }
  }

  return (
    <Button variant={variant} onClick={share}>
      <Icon name="share" className="h-4 w-4" />
      <span aria-live="polite">{note ?? label}</span>
    </Button>
  );
}
