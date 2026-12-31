"use client";

import { useActionState, useState } from "react";
import { ClaimLink } from "@/components/admin/ClaimLink";
import { LinkButton } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { FormMessages } from "@/components/ui/FormMessages";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { inviteCourtOwner, type ClaimLinkState } from "@/lib/admin/actions";
import { ownerInviteSchema } from "@/lib/validators/venue";
import { useLiveErrors } from "@/lib/hooks/useLiveErrors";

export function InviteOwnerForm() {
  const [result, action] = useActionState<ClaimLinkState, FormData>(inviteCourtOwner, {});
  const [state, check] = useLiveErrors(ownerInviteSchema, result);
  const v = state.values ?? {};
  const [sent, setSent] = useState(false);
  if (state.claim) {
    return (
      <div className="space-y-4">
        <ClaimLink url={state.claim.url} onSent={() => setSent(true)} />
        <LinkButton
          href={`/admin/venues/new?owner=${state.claim.userId}`}
          onClick={(e) => {
            if (!sent && !window.confirm("You haven't copied the link. It can't be shown again. Leave anyway?")) e.preventDefault();
          }}
        >
          Add their venue
        </LinkButton>
      </div>
    );
  }
  return (
    <form onChange={check} action={action} className="space-y-4" noValidate>
      <FormMessages state={state} />
      <Field name="full_name" label="Full name" required defaultValue={v.full_name} errors={state.fieldErrors?.full_name} />
      <Field
        name="email"
        label="Email (optional)"
        type="email"
        hint="Leave empty to get a link they use to add their own."
        defaultValue={v.email}
        errors={state.fieldErrors?.email}
      />
      <Field
        name="mobile_number"
        label="Mobile number"
        type="tel"
        inputMode="tel"
        placeholder="0917 123 4567"
        required
        defaultValue={v.mobile_number}
        errors={state.fieldErrors?.mobile_number}
      />
      <SubmitButton size="lg" fullWidth pendingText="Creating…">
        Create account
      </SubmitButton>
    </form>
  );
}
