"use client";

import { useActionState, useState } from "react";
import type { FormState } from "@/lib/auth/actions";
import { cancelClaimLink, createClaimLink, type ClaimLinkState } from "@/lib/admin/actions";
import { Button } from "@/components/ui/Button";
import { FormMessages } from "@/components/ui/FormMessages";
import { SubmitButton } from "@/components/ui/SubmitButton";

/** A freshly made link. It can't be shown again: only its hash is stored. */
export function ClaimLink({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="space-y-2 rounded-card border border-border bg-surface p-3">
      <p className="text-sm">
        Send this link to the owner only: whoever opens it first can take the account. It works for 14 days and is shown
        only now.
      </p>
      <p className="break-all text-sm font-semibold select-all">{url}</p>
      <Button
        variant="secondary"
        onClick={async () => {
          await navigator.clipboard.writeText(url);
          setCopied(true);
        }}
      >
        {copied ? "Copied" : "Copy link"}
      </Button>
    </div>
  );
}

/** New link / cancel link, for an owner who hasn't claimed their account. */
export function ClaimControls({ userId, active }: { userId: string; active: boolean }) {
  const [made, create] = useActionState<ClaimLinkState, FormData>(createClaimLink, {});
  const [cancelled, cancel] = useActionState<FormState, FormData>(cancelClaimLink, {});
  return (
    <div className="space-y-2">
      <FormMessages state={made} />
      <FormMessages state={cancelled} />
      {made.claim && active && <ClaimLink key={made.claim.url} url={made.claim.url} />}
      <div className="flex flex-wrap gap-2">
        <form action={create}>
          <input type="hidden" name="user_id" value={userId} />
          <SubmitButton variant="secondary" pendingText="Making…">
            New claim link
          </SubmitButton>
        </form>
        {active && (
          <form action={cancel}>
            <input type="hidden" name="user_id" value={userId} />
            <SubmitButton variant="secondary" pendingText="Cancelling…">
              Cancel link
            </SubmitButton>
          </form>
        )}
      </div>
    </div>
  );
}
