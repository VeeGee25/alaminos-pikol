"use client";

import { useState } from "react";
import { carryEmail } from "@/components/auth/carryEmail";
import { PasswordField } from "@/components/auth/PasswordField";
import type { FormState } from "@/lib/auth/actions";
import { Alert } from "@/components/ui/Alert";
import { Field } from "@/components/ui/Field";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { signUpSchema } from "@/lib/validators/auth";
import { useLiveErrors } from "@/lib/hooks/useLiveErrors";

export function SignupForm({ next, result, action }: { next: string; result: FormState; action: (data: FormData) => void }) {
  const [state, check] = useLiveErrors(signUpSchema, result);
  // Controlled, so a refused submit doesn't empty what was typed.
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  return (
    <form onChange={check} action={action} className="space-y-3 [@media(max-height:720px)]:space-y-2" noValidate>
      <input type="hidden" name="next" value={next} />
      {state.error && <Alert tone="error">{state.error}</Alert>}
      <Field
        ref={carryEmail}
        id="signup-email"
        name="email"
        label="Email"
        type="email"
        autoComplete="email"
        inputMode="email"
        required
        defaultValue={state.values?.email}
        errors={state.fieldErrors?.email}
      />
      <PasswordField
        id="signup-password"
        name="password"
        label="Password"
        hint="At least 8 characters."
        autoComplete="new-password"
        required
        minLength={8}
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        errors={state.fieldErrors?.password}
      />
      <PasswordField
        id="signup-confirm-password"
        name="confirm_password"
        label="Confirm password"
        autoComplete="new-password"
        required
        value={confirm}
        onChange={(e) => setConfirm(e.target.value)}
        errors={state.fieldErrors?.confirm_password}
      />
      <SubmitButton size="lg" fullWidth pendingText="Creating account…">
        Create account
      </SubmitButton>
    </form>
  );
}
