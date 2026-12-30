"use client";

import { useActionState, useState } from "react";
import type { FormState } from "@/lib/auth/actions";
import { setOwnerEmail } from "@/lib/admin/actions";
import { Icon } from "@/components/layout/Icon";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { FormMessages } from "@/components/ui/FormMessages";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { changeEmailSchema } from "@/lib/validators/auth";
import { useLiveErrors } from "@/lib/hooks/useLiveErrors";

/**
 * Edit button for an owner who has never signed in: set or fix their email and
 * send them the set-password link. The admin never sees or sets a password.
 */
export function EditOwnerEmail({ userId, email, invite = true }: { userId: string; email: string; invite?: boolean }) {
  const [open, setOpen] = useState(false);
  const [result, action] = useActionState<FormState, FormData>(setOwnerEmail, {});
  const [state, check] = useLiveErrors(changeEmailSchema, result);
  const saved = Boolean(state.message) && !result.error && !result.fieldErrors;

  if (!open) {
    return (
      <div className="space-y-2">
        {saved && <FormMessages state={state} />}
        <Button variant="secondary" onClick={() => setOpen(true)}>
          <Icon name="pencil" className="h-5 w-5" />
          Edit email
        </Button>
      </div>
    );
  }
  return (
    <form onChange={check} action={action} className="w-full space-y-3 rounded-card border border-border bg-surface p-3" noValidate>
      <FormMessages state={state} />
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
      <div className="flex gap-2">
        <SubmitButton pendingText={invite ? "Sending…" : "Saving…"}>{invite ? "Save and send link" : "Save email"}</SubmitButton>
        <Button variant="secondary" onClick={() => setOpen(false)}>
          {saved ? "Close" : "Cancel"}
        </Button>
      </div>
    </form>
  );
}
