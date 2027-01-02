"use client";

import { unstable_rethrow } from "next/navigation";
import { useActionState } from "react";
import { DeleteButton } from "@/components/ui/DeleteButton";
import { FormMessages } from "@/components/ui/FormMessages";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { deleteReport, setReportResolved } from "@/lib/admin/actions";
import type { FormState } from "@/lib/auth/actions";

type Action = (prev: FormState, fd: FormData) => Promise<FormState>;

/** A dropped connection stays on the card instead of taking down the page. */
const guard =
  (action: Action): Action =>
  async (prev, fd) => {
    try {
      return await action(prev, fd);
    } catch (error) {
      unstable_rethrow(error);
      return { error: "Couldn't reach the server. Check your connection and try again." };
    }
  };

/** Mark resolved, reopen, or undo either. `view` is the list to come back to. */
export function ResolveReportForm({
  id,
  resolve,
  view,
  label,
  pendingText,
  name,
  variant,
}: {
  id: string;
  resolve: boolean;
  view: string;
  label: string;
  pendingText: string;
  /** Says which report, for screen readers. */
  name?: string;
  variant: "primary" | "secondary";
}) {
  const [state, action] = useActionState(guard(setReportResolved), {});
  return (
    <form action={action} className="space-y-2">
      <FormMessages state={state} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="resolved" value={String(resolve)} />
      <input type="hidden" name="view" value={view} />
      <SubmitButton variant={variant} pendingText={pendingText} aria-label={name && `${label}: ${name}`}>
        {label}
      </SubmitButton>
    </form>
  );
}

export function DeleteReportForm({ id, view, name }: { id: string; view: string; name: string }) {
  const [state, action] = useActionState(guard(deleteReport), {});
  return (
    <form action={action} className="ml-auto space-y-2">
      <FormMessages state={state} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="view" value={view} />
      <DeleteButton
        variant="ghost-danger"
        pendingText="Deleting…"
        confirmMessage="Delete this report for good?"
        aria-label={`Delete: ${name}`}
      >
        Delete
      </DeleteButton>
    </form>
  );
}
