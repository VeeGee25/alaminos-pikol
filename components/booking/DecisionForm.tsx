"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { unstable_rethrow } from "next/navigation";
import type { FormState } from "@/lib/auth/actions";
import { decideBooking } from "@/lib/bookings/actions";
import { Button } from "@/components/ui/Button";
import { FormMessages } from "@/components/ui/FormMessages";
import { TextareaField } from "@/components/ui/Textarea";
import { rejectReasonSchema } from "@/lib/validators/forms";
import { useLiveErrors } from "@/lib/hooks/useLiveErrors";

const QUICK_REASONS = ["The court is already taken.", "The court is closed for weather.", "The court is under maintenance."];

/** A dropped connection must not take the request off the screen. */
async function send(prev: FormState, fd: FormData): Promise<FormState> {
  try {
    return await decideBooking(prev, fd);
  } catch (error) {
    unstable_rethrow(error);
    return { error: "That didn't send. Check your connection and tap again.", values: { reason: String(fd.get("reason") ?? "") } };
  }
}

/** Accept, or reject with a reason (asked for only after "Reject"). */
export function DecisionForm({ id, returnTo }: { id: string; returnTo: string }) {
  const [result, action, pending] = useActionState<FormState, FormData>(send, {});
  const [state, check] = useLiveErrors(rejectReasonSchema, result);
  const [rejecting, setRejecting] = useState(false);
  // "Back" also dismisses the failed result that was holding the reason open.
  const [dismissed, setDismissed] = useState<FormState | null>(null);
  const showReason = rejecting || (!!result.fieldErrors?.reason && result !== dismissed);

  // Keyboard users follow the swap: into the reason box, and back to Reject.
  const rejectButton = useRef<HTMLButtonElement>(null);
  const was = useRef(false);
  useEffect(() => {
    if (showReason && !was.current) document.getElementById(`reason-${id}`)?.focus();
    if (!showReason && was.current) rejectButton.current?.focus();
    was.current = showReason;
  }, [showReason, id]);

  /** Fills the field as if typed, so it stays editable and its error clears. */
  function fill(text: string) {
    const field = document.getElementById(`reason-${id}`);
    if (!(field instanceof HTMLTextAreaElement)) return;
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set?.call(field, text);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  }

  return (
    <form onChange={check} action={action} className="space-y-3" noValidate>
      <FormMessages state={state} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="return_to" value={returnTo} />
      {showReason && (
        <>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Quick reasons">
            {QUICK_REASONS.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => fill(r)}
                className="min-h-11 rounded-full border border-border bg-surface px-4 text-sm font-medium hover:bg-primary-light"
              >
                {r.replace("The court is ", "").replace(/^./, (c) => c.toUpperCase()).replace(".", "")}
              </button>
            ))}
          </div>
          <TextareaField
            id={`reason-${id}`}
            name="reason"
            label="Reason for the player"
            rows={2}
            maxLength={500}
            hint="Pick one above or write your own."
            defaultValue={state.values?.reason}
            errors={state.fieldErrors?.reason}
          />
        </>
      )}
      <div className="flex flex-wrap gap-2">
        {showReason ? (
          <>
            <Button type="submit" name="decision" value="reject" variant="danger" disabled={pending}>
              {pending ? "Rejecting…" : "Reject booking"}
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                setRejecting(false);
                setDismissed(result);
              }}
              disabled={pending}
            >
              Back
            </Button>
          </>
        ) : (
          <>
            <Button type="submit" name="decision" value="accept" disabled={pending}>
              {pending ? "Saving…" : "Accept"}
            </Button>
            <Button ref={rejectButton} variant="secondary" onClick={() => setRejecting(true)} disabled={pending}>
              Reject
            </Button>
          </>
        )}
      </div>
    </form>
  );
}
