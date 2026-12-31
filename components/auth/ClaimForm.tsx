"use client";

import type { FormState } from "@/lib/auth/actions";
import { claimOwnerAccount } from "@/lib/claims/actions";
import { Field } from "@/components/ui/Field";
import { FormMessages } from "@/components/ui/FormMessages";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { claimSchema } from "@/lib/validators/forms";
import { useLiveErrors } from "@/lib/hooks/useLiveErrors";
import { useSafeActionState } from "@/lib/hooks/useSafeActionState";

export function ClaimForm({ token, name }: { token: string; name: string }) {
  const [result, action] = useSafeActionState<FormState>(claimOwnerAccount, {});
  const [state, check] = useLiveErrors(claimSchema, result);
  return (
    <form onChange={check} action={action} className="space-y-4" noValidate>
      <p className="text-sm text-muted">
        {name ? `Hi ${name}. ` : ""}A court owner account is ready for you. Add your email and we&apos;ll send you a link
        to set your password.
      </p>
      <FormMessages state={state} />
      <input type="hidden" name="token" value={token} />
      <Field
        name="email"
        label="Your email"
        type="email"
        autoComplete="email"
        required
        defaultValue={state.values?.email}
        errors={state.fieldErrors?.email}
      />
      <SubmitButton size="lg" fullWidth pendingText="Sending…">
        Send my link
      </SubmitButton>
    </form>
  );
}
