"use client";

import Link from "next/link";
import { useActionState, type ReactNode } from "react";
import type { FormState } from "@/lib/auth/actions";
import { deleteCourt } from "@/lib/owner/actions";
import { Icon } from "@/components/layout/Icon";
import { FormError } from "@/components/ui/FormError";

const square = "inline-flex h-11 w-11 items-center justify-center rounded-xl border border-border bg-surface";

/** One court with its edit and delete buttons. An active court can't be deleted. */
export function CourtRow({
  courtId,
  venueId,
  name,
  active,
  children,
}: {
  courtId: string;
  venueId: string;
  name: string;
  active: boolean;
  /** The court's badges. */
  children: ReactNode;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(deleteCourt, {});
  return (
    <li className="rounded-xl border border-border p-3">
      <div className="flex flex-wrap items-center gap-3">
        <span className="hidden h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-primary-light text-primary sm:flex">
          <Icon name="court" className="h-8 w-8" />
        </span>
        <div className="min-w-0 flex-1 space-y-1">
          <p className="font-semibold">{name}</p>
          <div className="flex flex-wrap gap-1.5">{children}</div>
        </div>
        <Link href={`/owner/courts/${courtId}`} aria-label={`Edit ${name}`} className={`${square} text-primary hover:bg-primary-light`}>
          <Icon name="pencil" />
        </Link>
        <form
          action={action}
          onSubmit={(e) => {
            if (!confirm(`Delete ${name}? This can't be undone.`)) e.preventDefault();
          }}
        >
          <input type="hidden" name="court_id" value={courtId} />
          <input type="hidden" name="venue_id" value={venueId} />
          <button
            type="submit"
            aria-label={`Delete ${name}`}
            title={active ? "Make the court inactive before deleting it" : "Delete court"}
            disabled={active || pending}
            className={`${square} text-error hover:bg-error-soft disabled:cursor-not-allowed disabled:opacity-40`}
          >
            <Icon name="trash" />
          </button>
        </form>
      </div>
      <FormError message={state.error} />
    </li>
  );
}
