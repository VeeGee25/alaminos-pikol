"use client";

import { useState } from "react";
import { requestPasswordReset, type FormState } from "@/lib/auth/actions";
import { carryEmail } from "@/components/auth/carryEmail";
import { useCooldown } from "@/components/auth/useCooldown";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { FocusHeading } from "@/components/ui/FocusHeading";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { forgotPasswordSchema } from "@/lib/validators/auth";
import { useLiveErrors } from "@/lib/hooks/useLiveErrors";
import { useSafeActionState } from "@/lib/hooks/useSafeActionState";

export function ForgotPasswordForm({ next }: { next: string }) {
  // Remounting is how "use a different email" clears the sent state.
  const [attempt, setAttempt] = useState(0);
  return <Attempt key={attempt} next={next} restart={() => setAttempt(attempt + 1)} />;
}

function Attempt({ next, restart }: { next: string; restart: () => void }) {
  const [result, action] = useSafeActionState<FormState>(requestPasswordReset, {});
  const [state, check] = useLiveErrors(forgotPasswordSchema, result);
  const wait = useCooldown(result);
  const [sentTo, setSentTo] = useState("");
  // Kept apart from the answer, so a resend that fails stays on this view.
  if (result.message && !sentTo) setSentTo(result.values?.email ?? "");

  if (sentTo) {
    return (
      <form action={action} className="space-y-4" noValidate>
        <input type="hidden" name="email" value={sentTo} />
        <input type="hidden" name="next" value={next} />
        <FocusHeading className="text-center text-lg font-bold">Check your email</FocusHeading>
        {state.error && <Alert tone="error">{state.error}</Alert>}
        {state.message && <Alert tone="success">{state.message}</Alert>}
        <p className="text-sm text-muted">Nothing there? Look in your spam folder.</p>
        <SubmitButton variant="secondary" fullWidth disabled={wait > 0} pendingText="Sending…">
          {wait > 0 ? `Resend link in ${wait}s` : "Resend link"}
        </SubmitButton>
        <Button variant="ghost" fullWidth onClick={restart}>
          Use a different email
        </Button>
      </form>
    );
  }

  return (
    <form onChange={check} action={action} className="space-y-4" noValidate>
      <input type="hidden" name="next" value={next} />
      {state.error && <Alert tone="error">{state.error}</Alert>}
      <Field
        ref={carryEmail}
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
