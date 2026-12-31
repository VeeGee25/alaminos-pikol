"use client";

import Link from "next/link";
import { signInWithPassword, type FormState } from "@/lib/auth/actions";
import { carryEmail } from "@/components/auth/carryEmail";
import { PasswordField } from "@/components/auth/PasswordField";
import { ResendConfirmation } from "@/components/auth/ResendConfirmation";
import { Alert } from "@/components/ui/Alert";
import { Field } from "@/components/ui/Field";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { signInSchema } from "@/lib/validators/auth";
import { useLiveErrors } from "@/lib/hooks/useLiveErrors";
import { useSafeActionState } from "@/lib/hooks/useSafeActionState";

/** `linkError` explains a failed emailed link, and goes once the form is sent. */
export function LoginForm({ next, linkError }: { next: string; linkError?: string }) {
  const [result, action] = useSafeActionState<FormState>(signInWithPassword, {});
  const [state, check] = useLiveErrors(signInSchema, result);
  const submitted = Boolean(result.error || result.fieldErrors);
  return (
    <div className="space-y-2">
      <form onChange={check} action={action} className="space-y-3 [@media(max-height:720px)]:space-y-2" noValidate>
        <input type="hidden" name="next" value={next} />
        {linkError && !submitted && <Alert tone="error">{linkError}</Alert>}
        {state.error && <Alert tone="error">{state.error}</Alert>}
        <Field
          ref={carryEmail}
          id="login-email"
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
          id="login-password"
          name="password"
          label="Password"
          autoComplete="current-password"
          required
          errors={state.fieldErrors?.password}
        />
        <div className="text-right text-sm">
          <Link href={next === "/" ? "/forgot-password" : `/forgot-password?next=${encodeURIComponent(next)}`} className="inline-flex min-h-11 items-center font-medium text-primary underline-offset-2 hover:underline">
            Forgot password?
          </Link>
        </div>
        <SubmitButton size="lg" fullWidth pendingText="Logging in…">
          Log in
        </SubmitButton>
      </form>
      {result.unconfirmed && <ResendConfirmation email={result.unconfirmed} next={next} label="Send it again" />}
    </div>
  );
}
