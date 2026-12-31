"use client";

import type { ReactNode } from "react";
import { openProblemReport } from "@/lib/reports/client";

/** Opens the report form. Styled by where it sits. */
export function ReportProblemButton({
  className,
  errorId,
  message,
  children = "Report a problem",
}: {
  className?: string;
  errorId?: string;
  message?: string;
  children?: ReactNode;
}) {
  return (
    <button type="button" aria-haspopup="dialog" className={className} onClick={() => openProblemReport({ errorId, message })}>
      {children}
    </button>
  );
}
