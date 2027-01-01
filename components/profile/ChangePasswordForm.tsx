"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { changePassword, type FormState } from "@/lib/auth/actions";
import { useLiveErrors } from "@/lib/hooks/useLiveErrors";
import { changePasswordSchema } from "@/lib/validators/auth";
import { Field } from "@/components/ui/Field";
import { FormMessages } from "@/components/ui/FormMessages";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { useSafeActionState } from "@/lib/hooks/useSafeActionState";
import { keepInput } from "@/lib/reach-server";

export function ChangePasswordForm() {
  const [result, action] = useSafeActionState<FormState>(changePassword, {});
  const [state, check] = useLiveErrors(changePasswordSchema, result);
  const form = useRef<HTMLFormElement>(null);
  // Inputs are kept after a failure (onReset), so empty them here once it worked.
  useEffect(() => {
    if (result.message) form.current?.querySelectorAll("input").forEach((input) => (input.value = ""));
  }, [result]);
  return (
    <form ref={form} onChange={check} onReset={keepInput} action={action} className="space-y-4" noValidate>
      <FormMessages state={state} />
      <Field
        name="current_password"
        label="Current password"
        type="password"
        autoComplete="current-password"
        required
        errors={state.fieldErrors?.current_password}
      />
      <Field
        name="password"
        label="New password"
        type="password"
        autoComplete="new-password"
        required
        minLength={8}
        hint="At least 8 characters."
        errors={state.fieldErrors?.password}
      />
      <Field
        name="confirm_password"
        label="Confirm new password"
        type="password"
        autoComplete="new-password"
        required
        errors={state.fieldErrors?.confirm_password}
      />
      <p className="text-sm text-muted">
        Signed up with Google or Facebook, or forgot it?{" "}
        <Link
          href="/forgot-password"
          className="inline-flex min-h-11 items-center font-medium text-primary underline-offset-2 hover:underline"
        >
          Email me a link to set one
        </Link>
      </p>
      <SubmitButton variant="secondary" fullWidth pendingText="Saving…">
        Change password
      </SubmitButton>
    </form>
  );
}
