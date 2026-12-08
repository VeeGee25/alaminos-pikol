import type { ReactNode } from "react";
import { Card } from "./Card";

/** Placeholder for pages that later phases fill in. */
export function ComingSoon({ title, children, phase }: { title: string; children?: ReactNode; phase?: string }) {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{title}</h1>
      <Card>
        <p className="font-medium">Coming soon{phase ? ` (${phase})` : ""}.</p>
        {children && <div className="mt-2 text-sm text-muted">{children}</div>}
      </Card>
    </div>
  );
}
