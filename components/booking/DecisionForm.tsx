"use client";

import { useActionState, useState } from "react";
import type { FormState } from "@/lib/auth/actions";
import { decideBooking } from "@/lib/bookings/actions";
import { Button } from "@/components/ui/Button";
import { FormMessages } from "@/components/ui/FormMessages";
import { TextareaField } from "@/components/ui/Textarea";
import { rejectReasonSchema } from "@/lib/validators/forms";
import { useLiveErrors } from "@/lib/hooks/useLiveErrors";

/** Accept, or reject with a reason (asked for only after "Reject"). */
export function DecisionForm({ id, returnTo }: { id: string; returnTo: string }) {
  const [result, action, pending] = useActionState<FormState, FormData>(decideBooking, {});
  const [state, check] = useLiveErrors(rejectReasonSchema, result);
  const [rejecting, setRejecting] = useState(false);
  const showReason = rejecting || !!result.fieldErrors?.reason;

  return (
    <form onChange={check} action={action} className="space-y-3" noValidate>
      <FormMessages state={state} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="return_to" value={returnTo} />
      {showReason && (
        <TextareaField
          id={`reason-${id}`}
          name="reason"
          label="Reason for the player"
          rows={2}
          maxLength={500}
          hint="For example: the court is reserved for a tournament."
          defaultValue={state.values?.reason}
          errors={state.fieldErrors?.reason}
          autoFocus
        />
      )}
      <div className="flex flex-wrap gap-2">
        {showReason ? (
          <>
            <Button type="submit" name="decision" value="reject" variant="danger" disabled={pending}>
              {pending ? "Rejecting…" : "Reject booking"}
            </Button>
            <Button variant="ghost" onClick={() => setRejecting(false)} disabled={pending}>
              Back
            </Button>
          </>
        ) : (
          <>
            <Button type="submit" name="decision" value="accept" disabled={pending}>
              {pending ? "Saving…" : "Accept"}
            </Button>
            <Button variant="secondary" onClick={() => setRejecting(true)} disabled={pending}>
              Reject
            </Button>
          </>
        )}
      </div>
    </form>
  );
}
