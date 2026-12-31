"use client";

import { useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/Button";

const noop = () => () => {};

/** A freshly made link. It can't be shown again: only its hash is stored. */
export function ClaimLink({ url, onSent }: { url: string; onSent?: () => void }) {
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);
  const canShare = useSyncExternalStore(noop, () => "share" in navigator, () => false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      setFailed(true);
      return;
    }
    setCopied(true);
    setFailed(false);
    onSent?.();
  }

  return (
    <div className="space-y-2 rounded-card border border-border bg-surface p-3">
      <p className="text-sm">
        Send this link to the owner only: whoever opens it first can take the account. It works for 14 days and is shown
        only now.
      </p>
      <p className="break-all text-sm font-semibold select-all" onCopy={onSent}>
        {url}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" onClick={copy}>
          {copied ? "Copied" : "Copy link"}
        </Button>
        {canShare && (
          <Button
            variant="secondary"
            onClick={() =>
              navigator.share({ url }).then(onSent, () => {
                // Closing the share sheet is not an error.
              })
            }
          >
            Share
          </Button>
        )}
      </div>
      {failed && (
        <p role="alert" className="text-sm text-error">
          Couldn&apos;t copy. Select the link above and copy it by hand.
        </p>
      )}
    </div>
  );
}
