"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";

/** The instructions to paste into ChatGPT so it fills the venue's Reservations tab. */
export function ChatGptPrompt({ prompt }: { prompt: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="space-y-3">
      <textarea
        readOnly
        value={prompt}
        rows={16}
        className="w-full rounded-xl border border-border bg-background p-3 font-mono text-xs"
        onFocus={(e) => e.currentTarget.select()}
        aria-label="Prompt for ChatGPT"
      />
      <Button
        variant="secondary"
        onClick={async () => {
          await navigator.clipboard.writeText(prompt);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        }}
      >
        {copied ? "Copied" : "Copy prompt"}
      </Button>
    </div>
  );
}
