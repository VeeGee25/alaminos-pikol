import { useId, type InputHTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/cn";

/** Large-tap-target on/off switch with a label. A checkbox underneath, so forms submit it the same way. */
export function Toggle({
  label,
  hint,
  className,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: ReactNode; hint?: string }) {
  // The switch is named by its label alone; the hint is read as its description.
  const id = useId();
  return (
    <label className={cn("flex min-h-11 cursor-pointer items-start justify-between gap-3 rounded-xl py-2", className)}>
      <span className="text-sm">
        <span id={`${id}-label`} className="font-medium">{label}</span>
        {hint && <span id={`${id}-hint`} className="block text-pretty text-xs text-muted">{hint}</span>}
      </span>
      <input
        type="checkbox"
        role="switch"
        aria-labelledby={`${id}-label`}
        aria-describedby={hint ? `${id}-hint` : undefined}
        className="relative h-6 w-11 shrink-0 cursor-pointer appearance-none disabled:cursor-not-allowed disabled:opacity-60 rounded-full bg-field transition-colors before:absolute before:left-0.5 before:top-0.5 before:h-5 before:w-5 before:rounded-full before:bg-surface before:shadow before:transition-transform checked:bg-primary checked:before:translate-x-5"
        {...props}
      />
    </label>
  );
}
