"use client";

import { useActionState } from "react";
import { requestPasswordReset, type FormState } from "@/lib/auth/actions";
import { Alert } from "@/components/ui/Alert";
import { Field } from "@/components/ui/Field";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { forgotPasswordSchema } from "@/lib/validators/auth";
import { useLiveErrors } from "@/lib/hooks/useLiveErrors";

export function ForgotPasswordForm() {
  const [result, action] = useActionState<FormState, FormData>(requestPasswordReset, {});
  const [state, check] = useLiveErrors(forgotPasswordSchema, result);
  if (state.message) return <Alert tone="success">{state.message}</Alert>;
  return (
    <form onChange={check} action={action} className="space-y-4" noValidate>
      {state.error && <Alert tone="error">{state.error}</Alert>}
      <Field
        name="email"
        label="Email"
        type="email"
        autoComplete="email"
        inputMode="email"
        required
        defaultValue={state.values?.email}
        errors={state.fieldErrors?.email}
      />
      <SubmitButton size="lg" fullWidth pendingText="Sending…">
        Send reset link
      </SubmitButton>
    </form>
  );
}
