"use client";

import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";

/**
 * Keeps reports that arrive while the list is open behind a button, so the
 * cards don't move under a thumb about to tap. Key it by the list shown.
 */
export function HoldNewReports({
  items,
  loadedAt,
}: {
  items: Array<{ id: string; createdAt: string; node: ReactNode }>;
  loadedAt: string;
}) {
  const [since, setSince] = useState(() => Date.parse(loadedAt));
  const held = items.filter((i) => Date.parse(i.createdAt) > since);

  return (
    <div className="space-y-3">
      <div role="status">
        {held.length > 0 && (
          <Button
            variant="secondary"
            fullWidth
            onClick={() => setSince(Math.max(...held.map((i) => Date.parse(i.createdAt))))}
          >
            Show {held.length} new {held.length === 1 ? "report" : "reports"}
          </Button>
        )}
      </div>
      <ul className="space-y-3">
        {items
          .filter((i) => !held.includes(i))
          .map((i) => (
            <li key={i.id}>{i.node}</li>
          ))}
      </ul>
    </div>
  );
}
