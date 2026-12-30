"use client";

import Link from "next/link";
import { useActionState } from "react";
import { signInWithPassword, type FormState } from "@/lib/auth/actions";
import { Alert } from "@/components/ui/Alert";
import { AuthInput } from "@/components/auth/AuthInput";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { signInSchema } from "@/lib/validators/auth";
import { useLiveErrors } from "@/lib/hooks/useLiveErrors";

export function LoginForm({ next }: { next: string }) {
  const [result, action] = useActionState<FormState, FormData>(signInWithPassword, {});
  const [state, check] = useLiveErrors(signInSchema, result);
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
        label="Password"
        type="password"
        autoComplete="current-password"
        required
        errors={state.fieldErrors?.password}
      />
      <div className="text-right text-sm">
        <Link href="/forgot-password" className="font-medium text-primary underline-offset-2 hover:underline">
          Forgot password?
        </Link>
      </div>
      <SubmitButton size="lg" fullWidth pendingText="Logging in…">
        Log in
      </SubmitButton>
    </form>
  );
}
