"use client";

import { useState } from "react";
import type { FormState } from "@/lib/auth/actions";
import { withdrawOwnerApplication } from "@/lib/owner/applications";
import { Button } from "@/components/ui/Button";
import { FocusHeading } from "@/components/ui/FocusHeading";
import { FormMessages } from "@/components/ui/FormMessages";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { useSafeActionState } from "@/lib/hooks/useSafeActionState";

/** Withdraw, behind a second tap. */
export function WithdrawApplication() {
  const [state, action] = useSafeActionState<FormState>(withdrawOwnerApplication, {});
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <Button variant="ghost" className="!text-muted" onClick={() => setAsking(true)}>
        Withdraw
      </Button>
    );
  }
  return (
    <form action={action} className="w-full space-y-2">
      <FormMessages state={state} />
      <FocusHeading as="p" className="text-sm">
        Withdraw your application? Its details and file are deleted. You can apply again later.
      </FocusHeading>
      <div className="flex flex-wrap gap-2">
        <SubmitButton variant="danger-soft" pendingText="Withdrawing…">
          Yes, withdraw
        </SubmitButton>
        <Button variant="secondary" onClick={() => setAsking(false)}>
          Keep it
        </Button>
      </div>
    </form>
  );
}
