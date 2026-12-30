"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";

/** A freshly made link. It can't be shown again: only its hash is stored. */
export function ClaimLink({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="space-y-2 rounded-card border border-border bg-surface p-3">
      <p className="text-sm">
        Send this link to the owner only: whoever opens it first can take the account. It works for 14 days and is shown
        only now.
      </p>
      <p className="break-all text-sm font-semibold select-all">{url}</p>
      <Button
        variant="secondary"
        onClick={async () => {
          await navigator.clipboard.writeText(url);
          setCopied(true);
        }}
      >
        {copied ? "Copied" : "Copy link"}
      </Button>
    </div>
  );
}
