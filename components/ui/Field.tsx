import type { ComponentPropsWithRef, ReactNode } from "react";
import { Input } from "./Input";
import { Label } from "./Label";
import { FormError } from "./FormError";
import { cn } from "@/lib/cn";

interface FieldProps extends ComponentPropsWithRef<"input"> {
  name: string;
  label: string;
  errors?: string[];
  hint?: string;
  /** A control laid over the right end of the input, such as show/hide. */
  trailing?: ReactNode;
}

/** Label + input + hint + error, wired up with aria-describedby. */
export function Field({ name, label, errors, hint, id, trailing, ...props }: FieldProps) {
  const inputId = id ?? name;
  const errorId = `${inputId}-error`;
  const hintId = `${inputId}-hint`;
  const describedBy = [hint ? hintId : null, errors?.length ? errorId : null].filter(Boolean).join(" ") || undefined;
  return (
    <div>
      <Label htmlFor={inputId}>{label}</Label>
      <div className="relative">
        <Input
          id={inputId}
          name={name}
          invalid={!!errors?.length}
          aria-describedby={describedBy}
          {...props}
          className={cn(Boolean(trailing) && "pr-12", props.className)}
        />
        {trailing}
      </div>
      {hint && (
        <p id={hintId} className="mt-1 text-xs text-muted">
          {hint}
        </p>
      )}
      <FormError id={errorId} message={errors?.[0]} />
    </div>
  );
}
