import type { TextareaHTMLAttributes } from "react";
import { cn } from "@/lib/cn";
import { Label } from "./Label";
import { FormError } from "./FormError";

export function Textarea({ className, invalid, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement> & { invalid?: boolean }) {
  return (
    <textarea
      aria-invalid={invalid || undefined}
      className={cn(
        "block min-h-24 w-full rounded-xl border bg-surface px-3 py-2 text-base text-text placeholder:text-muted",
        invalid ? "border-error" : "border-border",
        className,
      )}
      {...props}
    />
  );
}

/** Label + textarea + hint + error. */
export function TextareaField({
  name,
  label,
  errors,
  hint,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement> & { name: string; label: string; errors?: string[]; hint?: string }) {
  const id = props.id ?? name;
  const describedBy = [hint ? `${id}-hint` : null, errors?.length ? `${id}-error` : null].filter(Boolean).join(" ") || undefined;
  return (
    <div>
      <Label htmlFor={id}>{label}</Label>
      <Textarea id={id} name={name} invalid={!!errors?.length} aria-describedby={describedBy} {...props} />
      {hint && (
        <p id={`${id}-hint`} className="mt-1 text-xs text-muted">
          {hint}
        </p>
      )}
      <FormError id={`${id}-error`} message={errors?.[0]} />
    </div>
  );
}
