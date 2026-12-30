"use client";

import { useEffect, useId, type RefObject } from "react";
import type { FormState } from "@/lib/auth/actions";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { FormMessages } from "@/components/ui/FormMessages";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { changeEmailSchema } from "@/lib/validators/auth";
import { useLiveErrors } from "@/lib/hooks/useLiveErrors";

/**
 * Dialog to set or fix an account's email. An owner who has never signed in is
 * sent the set-password link. The admin never sees or sets a password.
 */
export function EditEmailDialog({
  dialog,
  userId,
  email,
  invite,
  result,
  action,
}: {
  dialog: RefObject<HTMLDialogElement | null>;
  userId: string;
  email: string;
  invite: boolean;
  result: FormState;
  action: (fd: FormData) => void;
}) {
  const [state, check] = useLiveErrors(changeEmailSchema, result);
  const titleId = useId();

  // Saved: close, and let the card show the message.
  useEffect(() => {
    if (result.message && !result.error && !result.fieldErrors) dialog.current?.close();
  }, [result, dialog]);

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      className="m-auto w-[min(28rem,calc(100vw-2rem))] rounded-card border border-border bg-surface p-5 text-text shadow-lg backdrop:bg-text/40"
    >
      <form onChange={check} action={action} className="space-y-4" noValidate>
        <h2 id={titleId} className="text-lg font-bold">
          Edit email
        </h2>
        {state.error && <FormMessages state={state} />}
        <input type="hidden" name="user_id" value={userId} />
        <Field
          id={`email-${userId}`}
          name="email"
          label={invite ? "Owner's email" : "Email"}
          type="email"
          autoComplete="off"
          hint={invite ? "We email them a link to set their own password." : "Their password stays the same."}
          defaultValue={state.values?.email ?? email}
          errors={state.fieldErrors?.email}
        />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => dialog.current?.close()}>
            Cancel
          </Button>
          <SubmitButton pendingText={invite ? "Sending…" : "Saving…"}>{invite ? "Save and send link" : "Save email"}</SubmitButton>
        </div>
      </form>
    </dialog>
  );
}
