"use client";

import { useActionState } from "react";
import { ClaimLink } from "@/components/admin/ClaimLink";
import { FormMessages } from "@/components/ui/FormMessages";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { createClaimLink, type ClaimLinkState } from "@/lib/admin/actions";

/** For an owner who hasn't claimed their account: a fresh link, shown right here. */
export function NewClaimLink({ userId, replaces }: { userId: string; replaces: boolean }) {
  const [state, action] = useActionState<ClaimLinkState, FormData>(createClaimLink, {});
  return (
    <form
      action={action}
      className="space-y-2"
      onSubmit={(e) => {
        if (replaces && !window.confirm("Make a new link? The one you sent before stops working.")) e.preventDefault();
      }}
    >
      <input type="hidden" name="user_id" value={userId} />
      <SubmitButton variant="secondary" pendingText="Making…">
        New claim link
      </SubmitButton>
      <FormMessages state={state} />
      {state.claim && <ClaimLink key={state.claim.url} url={state.claim.url} />}
    </form>
  );
}
