"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/layout/Icon";
import { DropQueryParams } from "@/components/ui/DropQueryParams";
import { ResolveReportForm } from "./ReportForms";

const MESSAGES: Record<string, string> = {
  resolved: "Marked resolved.",
  reopened: "Reopened.",
  deleted: "Report deleted.",
  gone: "That report was already deleted.",
};

/**
 * What just happened, with Undo, where it can be seen however far down the list
 * you are. It keeps its own copy: the flags leave the address at once, and the
 * page's next live refresh no longer carries them.
 */
export function ReportToast({ done, report, view }: { done?: string; report?: string; view: string }) {
  const flag = done && MESSAGES[done] ? `${done}:${report ?? ""}` : "";
  const [seen, setSeen] = useState({ flag: "", view });
  const [shown, setShown] = useState<{ done: string; report?: string } | null>(null);
  const message = useRef<HTMLParagraphElement>(null);

  if (seen.flag !== flag || seen.view !== view) {
    setSeen({ flag, view });
    if (flag && flag !== seen.flag) setShown({ done: done!, report });
    // Moving to another list leaves the old news behind.
    else if (seen.view !== view) setShown(null);
  }

  // The card or button that had focus is gone, so the message takes it.
  useEffect(() => {
    if (shown) message.current?.focus({ preventScroll: true });
  }, [shown]);

  const undoable = shown?.report && (shown.done === "resolved" || shown.done === "reopened");

  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-3 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-30 mx-auto max-w-md lg:bottom-6"
    >
      {flag && <DropQueryParams key={flag} names={["done", "report"]} />}
      {shown && (
        <div className="pointer-events-auto flex items-center gap-3 rounded-xl border border-border bg-surface py-2 pl-4 pr-2 shadow-lg">
          <p ref={message} tabIndex={-1} className="min-w-0 flex-1 text-sm font-medium focus:outline-none focus-visible:outline-none">
            {MESSAGES[shown.done]}
          </p>
          {undoable && (
            <ResolveReportForm
              key={`${shown.done}:${shown.report}`}
              id={shown.report!}
              resolve={shown.done === "reopened"}
              view={view}
              label="Undo"
              pendingText="Undoing…"
              variant="secondary"
            />
          )}
          <button
            type="button"
            aria-label="Dismiss"
            onClick={() => setShown(null)}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-muted hover:bg-primary-light"
          >
            <Icon name="x" className="h-5 w-5" />
          </button>
        </div>
      )}
    </div>
  );
}
