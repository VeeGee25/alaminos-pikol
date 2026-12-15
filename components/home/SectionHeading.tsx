import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export function Eyebrow({ children, inverse = false }: { children: ReactNode; inverse?: boolean }) {
  return (
    <p className={cn("text-xs font-semibold uppercase tracking-[0.16em]", inverse ? "text-accent" : "text-primary")}>
      {children}
    </p>
  );
}

export function SectionHeading({
  id,
  eyebrow,
  title,
  description,
  action,
  tone = "default",
}: {
  id: string;
  eyebrow?: string;
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  tone?: "default" | "inverse";
}) {
  const inverse = tone === "inverse";
  return (
    <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div className="max-w-xl space-y-3">
        {eyebrow && <Eyebrow inverse={inverse}>{eyebrow}</Eyebrow>}
        <h2 id={id} className={cn("text-4xl font-extrabold tracking-tight md:text-5xl", inverse && "text-on-primary")}>
          {title}
        </h2>
        {description && <p className={cn("text-base", inverse ? "text-on-primary/80" : "text-muted")}>{description}</p>}
      </div>
      {action}
    </div>
  );
}
