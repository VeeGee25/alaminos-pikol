"use client";

import { useActionState, useState } from "react";
import type { FormState } from "@/lib/auth/actions";
import { cancelMyBooking, ownerCancelBooking } from "@/lib/bookings/actions";
import { CANCEL_REASON_LABELS, type CancelReason } from "@/lib/bookings/status";
import { Button } from "@/components/ui/Button";
import { FormError } from "@/components/ui/FormError";
import { FormMessages } from "@/components/ui/FormMessages";
import { Label } from "@/components/ui/Label";
import { Select } from "@/components/ui/Select";
import { TextareaField } from "@/components/ui/Textarea";
import { ownerCancelSchema } from "@/lib/validators/forms";
import { useLiveErrors } from "@/lib/hooks/useLiveErrors";

/** Player: "Cancel booking" → confirm. */
export function PlayerCancelForm({ id }: { id: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(cancelMyBooking, {});
  const [confirming, setConfirming] = useState(false);
  // "Keep it" puts away the error it was shown with.
  const [dismissed, setDismissed] = useState<FormState | null>(null);

  if (!confirming && (!state.error || state === dismissed)) {
    return (
      <Button variant="secondary" onClick={() => setConfirming(true)}>
        Cancel booking
      </Button>
    );
  }
  return (
    <form action={action} className="space-y-3">
      <FormMessages state={state} />
      <input type="hidden" name="id" value={id} />
      <p className="text-sm font-medium">Cancel this booking? The hours go back on the calendar for others.</p>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="danger" disabled={pending}>
          {pending ? "Cancelling…" : "Yes, cancel"}
        </Button>
        <Button
          variant="ghost"
          onClick={() => {
            setConfirming(false);
            setDismissed(state);
          }}
          disabled={pending}
        >
          Keep it
        </Button>
      </div>
    </form>
  );
}

/** Owner: cancel a confirmed booking with a reason (+ optional note). */
export function OwnerCancelForm({ id }: { id: string }) {
  const [result, action, pending] = useActionState<FormState, FormData>(ownerCancelBooking, {});
  const [state, check] = useLiveErrors(ownerCancelSchema, result);
  const [open, setOpen] = useState(false);
  const show = open || !!result.error || !!result.fieldErrors;

  if (!show) {
    return (
      <Button variant="secondary" onClick={() => setOpen(true)}>
        Cancel booking
      </Button>
    );
  }
  return (
    <form onChange={check} action={action} className="space-y-3" noValidate>
      <FormMessages state={state} />
      <input type="hidden" name="id" value={id} />
      <div>
        <Label htmlFor={`cancel-reason-${id}`}>Reason</Label>
        <Select
          id={`cancel-reason-${id}`}
          name="reason"
          defaultValue={state.values?.reason ?? ""}
          aria-invalid={!!state.fieldErrors?.reason || undefined}
          aria-describedby={state.fieldErrors?.reason ? `cancel-reason-${id}-error` : undefined}
        >
          <option value="" disabled>
            Choose a reason
          </option>
          {(Object.keys(CANCEL_REASON_LABELS) as CancelReason[]).map((r) => (
            <option key={r} value={r}>
              {CANCEL_REASON_LABELS[r]}
            </option>
          ))}
        </Select>
        <FormError id={`cancel-reason-${id}-error`} message={state.fieldErrors?.reason?.[0]} />
      </div>
      <TextareaField
        id={`cancel-note-${id}`}
        name="note"
        label="Note for the player (optional)"
        rows={2}
        maxLength={500}
        defaultValue={state.values?.note}
        errors={state.fieldErrors?.note}
      />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="danger" disabled={pending}>
          {pending ? "Cancelling…" : "Cancel booking"}
        </Button>
        <Button variant="ghost" onClick={() => setOpen(false)} disabled={pending}>
          Keep it
        </Button>
      </div>
    </form>
  );
}
