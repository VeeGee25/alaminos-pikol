"use client";

import { useEffect } from "react";
import { Button, buttonClasses } from "@/components/ui/Button";
import { ReportProblemButton } from "./ReportProblemButton";

export interface ErrorProps {
  error: unknown;
  retry: () => void;
}

/** What a crashed page shows, with a way to tell us about it. */
export function ErrorScreen({ error, retry }: ErrorProps) {
  const digest = error && typeof error === "object" && "digest" in error ? String(error.digest) : undefined;
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="mx-auto max-w-md space-y-4 px-4 py-16 text-center">
      <h1 className="text-2xl font-bold">Something went wrong</h1>
      <p className="text-sm text-muted">Try again. If it keeps happening, let us know.</p>
      <div className="flex flex-wrap justify-center gap-2">
        <Button onClick={() => retry()}>Try again</Button>
        <ReportProblemButton errorId={digest} className={buttonClasses({ variant: "secondary" })}>
          Report this
        </ReportProblemButton>
      </div>
    </div>
  );
}
