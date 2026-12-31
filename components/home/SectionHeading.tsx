import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export function SectionHeading({
  id,
  title,
  description,
  action,
  tone = "default",
}: {
  id: string;
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  tone?: "default" | "inverse";
}) {
  const inverse = tone === "inverse";
  return (
    <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div className="max-w-2xl space-y-3">
        <h2 id={id} className={cn("text-balance text-4xl font-extrabold tracking-tight md:text-5xl", inverse && "text-on-primary")}>
          {title}
        </h2>
        {description && <p className={cn("text-base", inverse ? "text-on-primary/80" : "text-muted")}>{description}</p>}
      </div>
      {action}
    </div>
  );
}
