import type { ReactNode } from "react";
import { Icon, type IconName } from "@/components/layout/Icon";
import { Card } from "@/components/ui/Card";
import { cn } from "@/lib/cn";

/** Titled card with an anchor id, used on owner editor pages. */
export function EditorSection({
  id,
  title,
  description,
  icon,
  action,
  className,
  children,
}: {
  id: string;
  title: string;
  description?: string;
  icon?: IconName;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className={cn("min-w-0", className)}>
      <Card className="h-full space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex items-start gap-3">
            {icon && <Icon name={icon} className="mt-0.5 h-6 w-6 shrink-0 text-primary" />}
            <div>
              <h2 id={`${id}-title`} className="text-lg font-semibold">
                {title}
              </h2>
              {description && <p className="mt-0.5 max-w-prose text-pretty text-sm text-muted">{description}</p>}
            </div>
          </div>
          {action}
        </div>
        {children}
      </Card>
    </section>
  );
}
