"use client";

import { useActionState, useState } from "react";
import type { FormState } from "@/lib/auth/actions";
import { deleteClosure } from "@/lib/closures/actions";
import { Button } from "@/components/ui/Button";
import { DeleteButton } from "@/components/ui/DeleteButton";
import { FormMessages } from "@/components/ui/FormMessages";

/** Remove a closure after a confirm step. */
export function DeleteClosureButton({ ids }: { ids: string[] }) {
  const [state, action, pending] = useActionState<FormState, FormData>(deleteClosure, {});
  const [confirming, setConfirming] = useState(false);

  // Ask first everywhere; on a phone the button that follows is also held.
  if (!confirming) {
    return (
      <Button variant="ghost" onClick={() => setConfirming(true)}>
        Remove
      </Button>
    );
  }
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <FormMessages state={state} />
      {ids.map((id) => (
        <input key={id} type="hidden" name="ids" value={id} />
      ))}
      <span className="text-sm">Reopen these hours? Cancelled bookings stay cancelled.</span>
      <DeleteButton pendingText="Removing…" disabled={pending}>
        Remove closure
      </DeleteButton>
      <Button variant="ghost" onClick={() => setConfirming(false)} disabled={pending}>
        Keep
      </Button>
    </form>
  );
}
