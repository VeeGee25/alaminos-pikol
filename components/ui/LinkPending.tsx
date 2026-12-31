"use client";

import { useLinkStatus } from "next/link";

/** Inside a <Link>: a small spinner while its page is on the way. */
export function LinkPending() {
  const { pending } = useLinkStatus();
  return pending ? (
    <span role="status" className="ml-1 inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent">
      <span className="sr-only">Loading</span>
    </span>
  ) : null;
}
