"use client";

import { updatePassword, type FormState } from "@/lib/auth/actions";
import { Alert } from "@/components/ui/Alert";
import { PasswordField } from "@/components/auth/PasswordField";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { updatePasswordSchema } from "@/lib/validators/auth";
import { useLiveErrors } from "@/lib/hooks/useLiveErrors";
import { useSafeActionState } from "@/lib/hooks/useSafeActionState";

export function UpdatePasswordForm() {
  const [result, action] = useSafeActionState<FormState>(updatePassword, {});
  const [state, check] = useLiveErrors(updatePasswordSchema, result);
  return (
    <form onChange={check} action={action} className="space-y-4" noValidate>
      {state.error && <Alert tone="error">{state.error}</Alert>}
      <PasswordField
        name="password"
        label="New password"
        autoComplete="new-password"
        required
        minLength={8}
        hint="At least 8 characters."
        errors={state.fieldErrors?.password}
      />
      <PasswordField
        name="confirm_password"
        label="Confirm new password"
        autoComplete="new-password"
        required
        errors={state.fieldErrors?.confirm_password}
      />
      <SubmitButton size="lg" fullWidth pendingText="Saving…">
        Save password
      </SubmitButton>
    </form>
  );
}
