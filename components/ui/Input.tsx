import type { ComponentPropsWithRef } from "react";
import { cn } from "@/lib/cn";

export interface InputProps extends ComponentPropsWithRef<"input"> {
  invalid?: boolean;
}

export function Input({ className, invalid, ...props }: InputProps) {
  return (
    <input
      aria-invalid={invalid || undefined}
      className={cn(
        "block min-h-11 w-full rounded-xl border bg-surface px-3 text-base text-text placeholder:text-muted",
        invalid ? "border-error" : "border-border",
        className,
      )}
      {...props}
    />
  );
}
