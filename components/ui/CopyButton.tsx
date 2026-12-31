"use client";

import { useState } from "react";
import { Icon } from "@/components/layout/Icon";
import { Button } from "./Button";

export function CopyButton({ value, label }: { value: string; label: string }) {
  const [note, setNote] = useState<string | null>(null);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setNote("Copied");
    } catch {
      setNote("Couldn't copy");
    }
    setTimeout(() => setNote(null), 2000);
  }

  return (
    <Button variant="secondary" className="px-3" onClick={copy}>
      <Icon name="copy" className="h-4 w-4" />
      <span aria-live="polite">{note ?? label}</span>
    </Button>
  );
}
