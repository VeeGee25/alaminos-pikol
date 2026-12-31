"use client";

import { ErrorScreen, type ErrorProps } from "@/components/reports/ErrorScreen";

/** Keeps the owner's navigation and request bar when a page fails. */
export default function Error(props: ErrorProps) {
  return <ErrorScreen {...props} />;
}
