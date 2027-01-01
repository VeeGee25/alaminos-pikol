"use client";

import { useActionState, useEffect, useRef, useState, type RefObject } from "react";
import type { FormState } from "@/lib/auth/actions";
import { confirmPayment, rejectPayment, setNoShow, submitPaymentProof, unmarkPayment } from "@/lib/payments/actions";
import { BUCKETS } from "@/lib/storage";
import { FileUpload } from "@/components/owner/FileUpload";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { FormError } from "@/components/ui/FormError";
import { FormMessages } from "@/components/ui/FormMessages";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { TextareaField } from "@/components/ui/Textarea";
import { proofSchema, rejectSchema } from "@/lib/validators/forms";
import { useLiveErrors } from "@/lib/hooks/useLiveErrors";
import { keepInput, reachServer } from "@/lib/reach-server";

/** Moves focus to the question when a two-step control opens, and back to its button when it closes. */
function useFocusSwap(open: boolean, question: RefObject<HTMLElement | null>, trigger: RefObject<HTMLButtonElement | null>) {
  const was = useRef(open);
  useEffect(() => {
    if (open && !was.current) question.current?.focus();
    if (!open && was.current) trigger.current?.focus();
    was.current = open;
  }, [open, question, trigger]);
}

/** Player: upload a GCash screenshot, enter the reference, send. */
export function PaymentProofForm({ bookingId }: { bookingId: string }) {
  const [result, action] = useActionState<FormState, FormData>(
    (prev, fd) => reachServer(() => submitPaymentProof(prev, fd), prev),
    {},
  );
  const [state, check] = useLiveErrors(proofSchema, result);
  const [proof, setProof] = useState<{ path: string; preview: string } | null>(null);

  // Free the local preview when it's replaced or the form goes away.
  useEffect(() => () => (proof ? URL.revokeObjectURL(proof.preview) : undefined), [proof]);

  const path = proof?.path ?? state.values?.proof_path ?? "";

  return (
    <form onChange={check} onReset={keepInput} action={action} className="space-y-4" noValidate>
      <FormMessages state={state} />
      <input type="hidden" name="id" value={bookingId} />
      <input type="hidden" name="proof_path" value={path} />

      <div className="space-y-2">
        <p className="text-sm font-medium">Screenshot of your payment</p>
        {proof && (
          // eslint-disable-next-line @next/next/no-img-element -- local preview (blob URL)
          <img src={proof.preview} alt="Your payment screenshot" className="max-h-64 rounded-xl border border-border object-contain" />
        )}
        {!proof && path && <p className="text-sm text-muted">Screenshot attached.</p>}
        <FileUpload
          bucket={BUCKETS.paymentProofs}
          folder={bookingId}
          label="Upload payment screenshot"
          buttonText={path ? "Choose another screenshot" : "Upload screenshot"}
          onUploaded={(p, file) => setProof({ path: p, preview: URL.createObjectURL(file) })}
        />
        <FormError message={state.fieldErrors?.proof_path?.[0]} />
      </div>

      <Field
        id={`reference-${bookingId}`}
        name="reference"
        label="Reference number"
        hint="From your GCash receipt, e.g. 1009 876 543210."
        autoComplete="off"
        inputMode="numeric"
        maxLength={100}
        defaultValue={state.values?.reference}
        errors={state.fieldErrors?.reference}
      />

      <SubmitButton pendingText="Sending…" disabled={!path}>
        Send payment proof
      </SubmitButton>
      {!path && <p className="text-sm text-muted">Add a screenshot to send your proof.</p>}
    </form>
  );
}

/** Owner: confirm proof (or mark paid for cash), reject proof with a note. */
export function OwnerPaymentActions({
  id,
  hasProof,
  returnTo,
  amount,
  who,
}: {
  id: string;
  /** Player and time, so repeated buttons have distinct names. */
  who: string;
  /** Shown in the confirm question, e.g. "₱200". */
  amount: string;
  /** Proof is waiting for review (otherwise the booking is unpaid). */
  hasProof: boolean;
  returnTo: string;
}) {
  const [confirmState, confirmAction, confirming] = useActionState<FormState, FormData>(
    (prev, fd) => reachServer(() => confirmPayment(prev, fd), prev),
    {},
  );
  const [rejectResult, rejectAction, rejectingNow] = useActionState<FormState, FormData>(
    (prev, fd) => reachServer(() => rejectPayment(prev, fd), prev),
    {},
  );
  const [rejectState, check] = useLiveErrors(rejectSchema, rejectResult);
  const [rejecting, setRejecting] = useState(false);
  const [sure, setSure] = useState(false);
  // "Back" also dismisses the failed result that was holding the note open.
  const [dismissed, setDismissed] = useState<FormState | null>(null);
  const showReject = rejecting || (!!(rejectResult.fieldErrors || rejectResult.error) && rejectResult !== dismissed);
  const question = useRef<HTMLParagraphElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useFocusSwap(sure, question, trigger);

  if (showReject) {
    return (
      <form onChange={check} onReset={keepInput} action={rejectAction} className="w-full space-y-3" noValidate>
        <FormMessages state={rejectState} />
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="return_to" value={returnTo} />
        <TextareaField
          id={`payment-note-${id}`}
          name="note"
          label="What's wrong? The player sees this."
          rows={2}
          maxLength={500}
          hint={`For example: we received less than ${amount}, or the screenshot is unreadable.`}
          defaultValue={rejectState.values?.note}
          errors={rejectState.fieldErrors?.note}
          autoFocus
        />
        <div className="flex flex-wrap gap-2">
          <Button type="submit" variant="danger" disabled={rejectingNow}>
            {rejectingNow ? "Sending…" : "Send back"}
          </Button>
          <Button
            variant="ghost"
            onClick={() => {
              setRejecting(false);
              setDismissed(rejectResult);
            }}
            disabled={rejectingNow}
          >
            Back
          </Button>
        </div>
      </form>
    );
  }

  return (
    <form action={confirmAction} className="space-y-3">
      <FormMessages state={confirmState} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="return_to" value={returnTo} />
      {sure && (
        <p ref={question} tabIndex={-1} className="text-sm font-medium">
          {hasProof ? `Did ${amount} reach your GCash?` : `Have you received ${amount}?`} The player is told it&apos;s paid.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {sure ? (
          // Keys keep a second tap on the first button from landing on a submit.
          <>
            <Button key="yes" type="submit" disabled={confirming}>
              {confirming ? "Saving…" : "Yes, mark paid"}
            </Button>
            <Button key="no" variant="ghost" onClick={() => setSure(false)} disabled={confirming}>
              Back
            </Button>
          </>
        ) : hasProof ? (
          <>
            <Button key="ask" ref={trigger} aria-label={`Confirm payment, ${who}`} onClick={() => setSure(true)}>
              Confirm payment
            </Button>
            <Button variant="secondary" aria-label={`Can't confirm, ${who}`} onClick={() => setRejecting(true)}>
              Can&apos;t confirm
            </Button>
          </>
        ) : (
          <Button key="mark" ref={trigger} variant="secondary" aria-label={`Mark as paid, ${who}`} onClick={() => setSure(true)}>
            Mark as paid
          </Button>
        )}
      </div>
    </form>
  );
}

/** Owner: take back a "paid" recorded by mistake. */
export function UnmarkPaidForm({ id, returnTo, who }: { id: string; returnTo: string; who: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    (prev, fd) => reachServer(() => unmarkPayment(prev, fd), prev),
    {},
  );
  const [sure, setSure] = useState(false);
  const question = useRef<HTMLSpanElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useFocusSwap(sure, question, trigger);

  return (
    <form action={action} className="space-y-2">
      <FormMessages state={state} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="return_to" value={returnTo} />
      {sure ? (
        <div className="flex flex-wrap items-center gap-2">
          <span ref={question} tabIndex={-1} className="text-sm font-medium">
            Recorded as paid by mistake? The player will be told.
          </span>
          <Button key="yes" type="submit" variant="danger" disabled={pending}>
            {pending ? "Saving…" : "Yes, mark unpaid"}
          </Button>
          <Button variant="ghost" onClick={() => setSure(false)} disabled={pending}>
            Back
          </Button>
        </div>
      ) : (
        <Button key="ask" ref={trigger} variant="ghost" aria-label={`Mark as unpaid, ${who}`} onClick={() => setSure(true)}>
          Mark as unpaid
        </Button>
      )}
    </form>
  );
}

/** Owner: mark a finished booking as a no-show, or undo it. */
export function NoShowForm({
  id,
  isNoShow,
  returnTo,
  amount,
  who,
}: {
  id: string;
  isNoShow: boolean;
  returnTo: string;
  amount: string;
  who: string;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    (prev, fd) => reachServer(() => setNoShow(prev, fd), prev),
    {},
  );
  const [sure, setSure] = useState(false);
  const question = useRef<HTMLSpanElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useFocusSwap(sure, question, trigger);

  return (
    <form action={action} className="space-y-2">
      <FormMessages state={state} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="return_to" value={returnTo} />
      <input type="hidden" name="no_show" value={isNoShow ? "false" : "true"} />
      {isNoShow ? (
        <Button type="submit" variant="ghost" disabled={pending} aria-label={`Undo no-show, ${who}`}>
          {pending ? "Saving…" : "Undo no-show"}
        </Button>
      ) : sure ? (
        <div className="flex flex-wrap items-center gap-2">
          <span ref={question} tabIndex={-1} className="text-sm font-medium">
            The player didn&apos;t come? This takes {amount} out of your sales and adds to their no-show record. You can undo it.
          </span>
          <Button type="submit" variant="danger" disabled={pending}>
            {pending ? "Saving…" : "Mark no-show"}
          </Button>
          <Button variant="ghost" onClick={() => setSure(false)} disabled={pending}>
            Back
          </Button>
        </div>
      ) : (
        <Button ref={trigger} variant="ghost" aria-label={`Mark as no-show, ${who}`} onClick={() => setSure(true)}>
          Mark as no-show
        </Button>
      )}
    </form>
  );
}

/** Player: swap proof the venue hasn't confirmed yet. */
export function ReplaceProof({ bookingId }: { bookingId: string }) {
  const [open, setOpen] = useState(false);
  const question = useRef<HTMLParagraphElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useFocusSwap(open, question, trigger);

  if (!open) {
    return (
      <Button ref={trigger} variant="secondary" onClick={() => setOpen(true)}>
        Send a different screenshot
      </Button>
    );
  }
  return (
    <div className="space-y-3 border-t border-border pt-3">
      <p ref={question} tabIndex={-1} className="font-medium">
        The new screenshot and reference replace the ones you sent.
      </p>
      <PaymentProofForm bookingId={bookingId} />
      <Button variant="ghost" onClick={() => setOpen(false)}>
        Back
      </Button>
    </div>
  );
}
