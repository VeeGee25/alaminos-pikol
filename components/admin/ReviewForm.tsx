"use client";

import { useActionState, useState } from "react";
import type { FormState } from "@/lib/auth/actions";
import { reviewOwnerApplication } from "@/lib/admin/actions";
import { Button } from "@/components/ui/Button";
import { FormMessages } from "@/components/ui/FormMessages";
import { TextareaField } from "@/components/ui/Textarea";
import { reviewNoteSchema } from "@/lib/validators/venue";
import { useLiveErrors } from "@/lib/hooks/useLiveErrors";

const noteSchema = reviewNoteSchema.pick({ note: true });

export function ReviewForm({ id, business }: { id: string; business: string }) {
  const [decision, setDecision] = useState<"approve" | "reject">("approve");
  const [result, action, pending] = useActionState<FormState, FormData>(reviewOwnerApplication, {});
  const [state, check] = useLiveErrors(noteSchema, result);
  return (
    <form onChange={check} action={action} className="space-y-3" noValidate>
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
        <Button
          type="submit"
          name="decision"
          value="approve"
          disabled={pending}
          onClick={(e) => {
            if (!window.confirm(`Approve ${business}? They become a court owner and can list venues.`)) e.preventDefault();
            else setDecision("approve");
          }}
        >
          {pending && decision === "approve" ? "Approving…" : "Approve"}
        </Button>
        <Button
          type="submit"
          name="decision"
          value="reject"
          variant="secondary"
          disabled={pending}
          onClick={() => setDecision("reject")}
        >
          {pending && decision === "reject" ? "Rejecting…" : "Reject"}
        </Button>
      </div>
    </form>
  );
}
