"use client";

import type { ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { buttonClasses } from "@/components/ui/Button";

/** Disabled while the trip to the provider starts, so it isn't tapped twice. */
export function ProviderButton({ label, children }: { label: string; children: ReactNode }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      aria-busy={pending || undefined}
      className={buttonClasses({ variant: "secondary", fullWidth: true, className: "!border-0 !bg-white hover:!bg-primary-light" })}
    >
      {children}
      {pending ? `Opening ${label}…` : `Continue with ${label}`}
    </button>
  );
}
