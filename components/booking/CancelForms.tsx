"use client";

import { useActionState, useEffect, useRef, useState } from "react";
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
import { keepInput, reachServer } from "@/lib/reach-server";

/** Player: "Cancel booking" → confirm, naming what will be lost. */
export function PlayerCancelForm({
  id,
  summary,
  sessionNote,
  label = "Cancel booking",
}: {
  id: string;
  /** Which booking: court and time. */
  summary: string;
  /** What else goes with it, e.g. an Open Play session. */
  sessionNote?: string | null;
  label?: string;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    (prev, fd) => reachServer(() => cancelMyBooking(prev, fd), prev),
    {},
  );
  const [confirming, setConfirming] = useState(false);
  // "Back" puts away the error it was shown with.
  const [dismissed, setDismissed] = useState<FormState | null>(null);
  const show = confirming || (!!state.error && state !== dismissed);
  const trigger = useRef<HTMLButtonElement>(null);
  const question = useRef<HTMLParagraphElement>(null);
  const was = useRef(false);
  // Keep keyboard and screen-reader users with the control that just changed.
  useEffect(() => {
    if (show && !was.current) question.current?.focus();
    if (!show && was.current) trigger.current?.focus();
    was.current = show;
  }, [show]);

  if (!show) {
    return (
      <Button ref={trigger} variant="secondary" onClick={() => setConfirming(true)}>
        {label}
      </Button>
    );
  }
  return (
    <form action={action} className="space-y-3">
      <FormMessages state={state} />
      <input type="hidden" name="id" value={id} />
      <p ref={question} tabIndex={-1} className="text-sm font-medium text-text">
        Cancel {summary}? This can&apos;t be undone, and the hours go back on the calendar for others.
      </p>
      {sessionNote && <p className="text-sm font-medium text-error">{sessionNote}</p>}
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
          Back
        </Button>
      </div>
    </form>
  );
}

/** Owner: cancel a confirmed booking, or end a game in progress, with a reason (+ optional note). */
export function OwnerCancelForm({
  id,
  returnTo,
  moneyNote,
  endsEarly = false,
}: {
  id: string;
  returnTo: string;
  /** Hours already played stay charged, so this ends the game rather than cancelling it. */
  endsEarly?: boolean;
  /** Money already sent that cancelling won't return. */
  moneyNote: string | null;
}) {
  const [result, action, pending] = useActionState<FormState, FormData>(
    (prev, fd) => reachServer(() => ownerCancelBooking(prev, fd), prev),
    {},
  );
  const [state, check] = useLiveErrors(ownerCancelSchema, result);
  const [open, setOpen] = useState(false);
  const [dismissed, setDismissed] = useState<FormState | null>(null);
  const show = open || (!!(result.error || result.fieldErrors) && result !== dismissed);
  const verb = endsEarly ? "End game" : "Cancel booking";
  const trigger = useRef<HTMLButtonElement>(null);
  const was = useRef(false);
  useEffect(() => {
    if (show && !was.current) document.getElementById(`cancel-reason-${id}`)?.focus();
    if (!show && was.current) trigger.current?.focus();
    was.current = show;
  }, [show, id]);

  if (!show) {
    return (
      <Button ref={trigger} variant="danger-soft" onClick={() => setOpen(true)}>
        {verb}
      </Button>
    );
  }
  return (
    <form onChange={check} onReset={keepInput} action={action} className="space-y-3" noValidate>
      <FormMessages state={state} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="return_to" value={returnTo} />
      {moneyNote && <p className="text-sm font-semibold text-error">{moneyNote}</p>}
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
          {pending ? (endsEarly ? "Ending…" : "Cancelling…") : verb}
        </Button>
        <Button
          variant="ghost"
          onClick={() => {
            setOpen(false);
            setDismissed(result);
          }}
          disabled={pending}
        >
          Back
        </Button>
      </div>
    </form>
  );
}
