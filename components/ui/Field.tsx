import type { InputHTMLAttributes } from "react";
import { Input } from "./Input";
import { Label } from "./Label";
import { FormError } from "./FormError";

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  name: string;
  label: string;
  errors?: string[];
  hint?: string;
}

/** Label + input + hint + error, wired up with aria-describedby. */
export function Field({ name, label, errors, hint, id, ...props }: FieldProps) {
  const inputId = id ?? name;
  const errorId = `${inputId}-error`;
  const hintId = `${inputId}-hint`;
  const describedBy = [hint ? hintId : null, errors?.length ? errorId : null].filter(Boolean).join(" ") || undefined;
  return (
    <div>
      <Label htmlFor={inputId}>{label}</Label>
      <Input id={inputId} name={name} invalid={!!errors?.length} aria-describedby={describedBy} {...props} />
      {hint && (
        <p id={hintId} className="mt-1 text-xs text-muted">
          {hint}
        </p>
      )}
      <FormError id={errorId} message={errors?.[0]} />
    </div>
  );
}
