"use client";

import { useState } from "react";
import { Icon } from "@/components/layout/Icon";

/** An email address that copies itself to the clipboard when tapped. */
export function CopyEmail({ email }: { email: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(email);
    } catch {
      // No clipboard access: the address stays selectable to copy by hand.
      return;
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <button
      type="button"
      onClick={copy}
      title="Copy email"
      className="-my-2.5 inline cursor-pointer select-text py-2.5 break-all text-left font-semibold text-text underline decoration-dotted underline-offset-4 hover:text-primary"
    >
      {email}
      <Icon name={copied ? "check" : "copy"} className="ml-1 inline h-4 w-4 align-text-bottom" />
      <span role="status" className={copied ? "ml-1 text-xs text-primary" : "sr-only"}>
        {copied ? "Copied" : ""}
      </span>
    </button>
  );
}
