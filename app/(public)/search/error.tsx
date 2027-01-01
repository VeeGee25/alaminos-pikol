"use client";

import { ErrorScreen, type ErrorProps } from "@/components/reports/ErrorScreen";
import { buttonClasses } from "@/components/ui/Button";

export default function Error(props: ErrorProps) {
  return (
    <ErrorScreen {...props} title="We couldn't load the schedule" message="Check your connection and try again. If it keeps happening, let us know.">
      {/* A full load, so a bad address in the current one is left behind. */}
      <a href="/search" className={buttonClasses({ variant: "secondary" })}>
        Start a new search
      </a>
    </ErrorScreen>
  );
}
