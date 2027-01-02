"use client";

import { ErrorScreen, type ErrorProps } from "@/components/reports/ErrorScreen";

/** Inside the admin layout, so a failed page keeps the menu around it. */
export default function AdminError(props: ErrorProps) {
  return <ErrorScreen {...props} />;
}
