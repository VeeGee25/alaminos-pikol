"use client";

import { useActionState } from "react";
import { Field } from "@/components/ui/Field";
import { FormMessages } from "@/components/ui/FormMessages";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { inviteCourtOwner } from "@/lib/admin/actions";
import type { FormState } from "@/lib/auth/actions";

export function InviteOwnerForm() {
  const [state, action] = useActionState<FormState, FormData>(inviteCourtOwner, {});
  const v = state.values ?? {};
  return (
    <form action={action} className="space-y-4" noValidate>
      <FormMessages state={state} />
      <Field name="full_name" label="Full name" required defaultValue={v.full_name} errors={state.fieldErrors?.full_name} />
      <Field name="email" label="Email" type="email" required defaultValue={v.email} errors={state.fieldErrors?.email} />
      <Field
        name="mobile_number"
        label="Mobile number"
        type="tel"
        inputMode="tel"
        placeholder="0917 123 4567"
        required
        defaultValue={v.mobile_number}
        errors={state.fieldErrors?.mobile_number}
      />
      <SubmitButton size="lg" fullWidth pendingText="Sending…">
        Send invite
      </SubmitButton>
    </form>
  );
}
