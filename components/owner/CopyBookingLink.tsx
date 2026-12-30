"use client";

import { useState } from "react";
import { Icon } from "@/components/layout/Icon";
import { Button } from "@/components/ui/Button";

/** Copies the venue's public page address, where players book. */
export function CopyBookingLink({ path }: { path: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      variant="secondary"
      onClick={async () => {
        const url = `${window.location.origin}${path}`;
        try {
          await navigator.clipboard.writeText(url);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        } catch {
          // Some in-app browsers block the clipboard: show the link to copy by hand.
          window.prompt("Copy your booking link:", url);
        }
      }}
    >
      <Icon name={copied ? "check" : "copy"} className="h-4 w-4" />
      <span aria-live="polite">{copied ? "Link copied" : "Copy booking link"}</span>
    </Button>
  );
}
