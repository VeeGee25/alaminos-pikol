"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";

/** The instructions to paste into ChatGPT so it fills the venue's Reservations tab. */
export function ChatGptPrompt({ prompt }: { prompt: string }) {
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);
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
          try {
            await navigator.clipboard.writeText(prompt);
          } catch {
            setFailed(true);
            return;
          }
          setFailed(false);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        }}
      >
        {copied ? "Copied" : "Copy prompt"}
      </Button>
      {failed && (
        <p role="alert" className="text-sm text-error">
          Couldn&apos;t copy. Select the text above and copy it by hand.
        </p>
      )}
    </div>
  );
}
