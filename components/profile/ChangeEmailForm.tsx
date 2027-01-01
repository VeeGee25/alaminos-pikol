"use client";

import { changeEmail, type FormState } from "@/lib/auth/actions";
import { Alert } from "@/components/ui/Alert";
import { Field } from "@/components/ui/Field";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { changeEmailSchema } from "@/lib/validators/auth";
import { useLiveErrors } from "@/lib/hooks/useLiveErrors";
import { useSafeActionState } from "@/lib/hooks/useSafeActionState";
import { keepInput } from "@/lib/reach-server";

export function ChangeEmailForm({ pendingEmail }: { pendingEmail?: string }) {
  const [result, action] = useSafeActionState<FormState>(changeEmail, {});
  const [state, check] = useLiveErrors(changeEmailSchema, result);
  return (
    <form onChange={check} onReset={keepInput} action={action} className="space-y-4" noValidate>
      {state.error && <Alert tone="error">{state.error}</Alert>}
      {state.message && <Alert tone="success">{state.message}</Alert>}
      {pendingEmail && !state.message && (
        <Alert tone="info">
          Waiting for you to confirm {pendingEmail}. Check both inboxes, or enter it again to resend the links. To keep
          your current email, leave the links unopened.
        </Alert>
      )}
      <Field
        name="email"
        label="New email"
        type="email"
        autoComplete="email"
        required
        defaultValue={state.values?.email}
        errors={state.fieldErrors?.email}
      />
      <SubmitButton variant="secondary" fullWidth pendingText="Sending…">
        Change email
      </SubmitButton>
    </form>
  );
}
