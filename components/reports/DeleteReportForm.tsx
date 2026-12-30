"use client";

import { useActionState } from "react";
import { DeleteButton } from "@/components/ui/DeleteButton";
import { FormMessages } from "@/components/ui/FormMessages";
import { deleteReport } from "@/lib/admin/actions";
import type { FormState } from "@/lib/auth/actions";

export function DeleteReportForm({ id }: { id: string }) {
  const [state, action] = useActionState<FormState, FormData>(deleteReport, {});
  return (
    <form action={action} className="space-y-2">
      <FormMessages state={state} />
      <input type="hidden" name="id" value={id} />
      <DeleteButton variant="danger-soft" pendingText="Deleting…" confirmMessage="Delete this report for good?">
        Delete
      </DeleteButton>
    </form>
  );
}
