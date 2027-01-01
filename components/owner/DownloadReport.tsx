"use client";

import { useState } from "react";
import { buttonClasses } from "@/components/ui/Button";
import { FormError } from "@/components/ui/FormError";

const FAILED = "We couldn't make the report. Check your connection, reload the page and try again.";

/** The Excel download, with progress and a readable failure. A plain link without JavaScript. */
export function DownloadReport({ href }: { href: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function download(e: React.MouseEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(undefined);
    try {
      const res = await fetch(href);
      // A signed-out session answers with a page, not a file.
      if (!res.ok || !res.headers.get("content-type")?.includes("spreadsheetml")) throw new Error();
      const url = URL.createObjectURL(await res.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = res.headers.get("content-disposition")?.match(/filename="([^"]+)"/)?.[1] ?? "sales-report.xlsx";
      link.click();
      // Revoking at once can cancel the save on some phones.
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch {
      setError(FAILED);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      <a href={href} download onClick={download} aria-busy={busy} className={buttonClasses()}>
        {busy ? "Preparing report…" : "Download Excel report"}
      </a>
      <FormError message={error} />
    </div>
  );
}
