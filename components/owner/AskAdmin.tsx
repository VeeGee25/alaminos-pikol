"use client";

import { openProblemReport } from "@/lib/reports/client";

/** A way to reach the admin that they can answer: the form takes a reply address. */
export function AskAdmin({ lead = "Stuck or have a question?" }: { lead?: string }) {
  return (
    <p className="text-sm text-muted">
      {lead}{" "}
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => openProblemReport({ ask: true })}
        className="inline-flex min-h-11 cursor-pointer items-center font-semibold text-primary underline-offset-2 hover:underline"
      >
        Ask the admin
      </button>
    </p>
  );
}
