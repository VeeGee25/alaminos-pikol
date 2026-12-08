"use client";

import { useActionState } from "react";
import type { FormState } from "@/lib/auth/actions";
import { reviewOwnerApplication } from "@/lib/admin/actions";
import { Button } from "@/components/ui/Button";
import { FormMessages } from "@/components/ui/FormMessages";
import { TextareaField } from "@/components/ui/Textarea";

export function ReviewForm({ id }: { id: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(reviewOwnerApplication, {});
  return (
    <form action={action} className="space-y-3" noValidate>
      <FormMessages state={state} />
      <input type="hidden" name="id" value={id} />
      <TextareaField
        id={`note-${id}`}
        name="note"
        label="Note to applicant"
        rows={2}
        hint="Required when rejecting."
        defaultValue={state.values?.note}
        errors={state.fieldErrors?.note}
      />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" name="decision" value="approve" disabled={pending}>
          Approve
        </Button>
        <Button type="submit" name="decision" value="reject" variant="secondary" disabled={pending}>
          Reject
        </Button>
      </div>
    </form>
  );
}
