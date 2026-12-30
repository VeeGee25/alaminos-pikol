"use client";

// Replaces the root layout when that is what crashed, so it brings its own styles and dialog.
import { ErrorScreen, type ErrorProps } from "@/components/reports/ErrorScreen";
import { ProblemReporter } from "@/components/reports/ProblemReporter";
import "./globals.css";

export default function GlobalError(props: ErrorProps) {
  return (
    <html lang="en">
      <body>
        <title>Something went wrong</title>
        <ErrorScreen {...props} />
        <ProblemReporter />
      </body>
    </html>
  );
}
