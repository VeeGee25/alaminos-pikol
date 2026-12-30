"use client";

import { useActionState } from "react";
import { signUp, type FormState } from "@/lib/auth/actions";
import { Alert } from "@/components/ui/Alert";
import { AuthInput } from "@/components/auth/AuthInput";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { signUpSchema } from "@/lib/validators/auth";
import { useLiveErrors } from "@/lib/hooks/useLiveErrors";

export function SignupForm({ next }: { next: string }) {
  const [result, action] = useActionState<FormState, FormData>(signUp, {});
  const [state, check] = useLiveErrors(signUpSchema, result);
  if (state.message) {
    return (
      <Alert tone="success">
        <p className="font-semibold">Check your email</p>
        <p className="mt-1">{state.message}</p>
      </Alert>
    );
  }
  return (
    <form onChange={check} action={action} className="space-y-3 [@media(max-height:720px)]:space-y-2" noValidate>
      <input type="hidden" name="next" value={next} />
      {state.error && <Alert tone="error">{state.error}</Alert>}
      <AuthInput
        icon="mail"
        name="email"
        label="Email"
        type="email"
        autoComplete="email"
        inputMode="email"
        required
        defaultValue={state.values?.email}
        errors={state.fieldErrors?.email}
      />
      <AuthInput
        icon="lock"
        name="password"
        label="Password (8+ characters)"
        type="password"
        autoComplete="new-password"
        required
        minLength={8}
        errors={state.fieldErrors?.password}
      />
      <AuthInput
        icon="lock"
        name="confirm_password"
        label="Confirm password"
        type="password"
        autoComplete="new-password"
        required
        errors={state.fieldErrors?.confirm_password}
      />
      <SubmitButton size="lg" fullWidth pendingText="Creating account…">
        Create account
      </SubmitButton>
    </form>
  );
}
