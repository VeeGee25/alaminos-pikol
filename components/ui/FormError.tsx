import { cn } from "@/lib/cn";

/** Field-level or form-level error text. Renders nothing when empty. */
export function FormError({ id, message, className }: { id?: string; message?: string | null; className?: string }) {
  if (!message) return null;
  return (
    <p id={id} role="alert" className={cn("mt-1 text-sm text-error", className)}>
      {message}
    </p>
  );
}
