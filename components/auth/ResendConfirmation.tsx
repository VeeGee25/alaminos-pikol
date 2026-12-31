"use client";

import { resendConfirmation, type FormState } from "@/lib/auth/actions";
import { carryEmail } from "@/components/auth/carryEmail";
import { useCooldown } from "@/components/auth/useCooldown";
import { Alert } from "@/components/ui/Alert";
import { Field } from "@/components/ui/Field";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { useSafeActionState } from "@/lib/hooks/useSafeActionState";

/** Sends the confirmation link again. Without `email` it asks for one. */
export function ResendConfirmation({
  email,
  next,
  label = "Send a new link",
  startWaiting = false,
}: {
  email?: string;
  next: string;
  label?: string;
  /** A link has only just gone out, so the button starts on its countdown. */
  startWaiting?: boolean;
}) {
  const [state, action] = useSafeActionState<FormState>(resendConfirmation, {});
  const wait = useCooldown(state, startWaiting);

  return (
    <form action={action} className="space-y-2" noValidate>
      <input type="hidden" name="next" value={next} />
      {state.error && <Alert tone="error">{state.error}</Alert>}
      {state.message && <Alert tone="success">{state.message}</Alert>}
      {email ? (
        <input type="hidden" name="email" value={email} />
      ) : (
        <Field
          ref={carryEmail}
          id="resend-email"
          name="email"
          label="Email for the new link"
          type="email"
          autoComplete="email"
          inputMode="email"
          defaultValue={state.values?.email}
          errors={state.fieldErrors?.email}
        />
      )}
      <SubmitButton variant="secondary" fullWidth disabled={wait > 0} pendingText="Sending…">
        {wait > 0 ? `${label} in ${wait}s` : label}
      </SubmitButton>
    </form>
  );
}
