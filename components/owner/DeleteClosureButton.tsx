"use client";

import { useActionState, useState } from "react";
import type { FormState } from "@/lib/auth/actions";
import { deleteClosure } from "@/lib/closures/actions";
import { Button } from "@/components/ui/Button";
import { FormMessages } from "@/components/ui/FormMessages";

/** Remove a closure after a confirm step. */
export function DeleteClosureButton({ ids }: { ids: string[] }) {
  const [state, action, pending] = useActionState<FormState, FormData>(deleteClosure, {});
  const [confirming, setConfirming] = useState(false);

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
      <Button type="submit" variant="danger" disabled={pending}>
        {pending ? "Removing…" : "Remove closure"}
      </Button>
      <Button variant="ghost" onClick={() => setConfirming(false)} disabled={pending}>
        Keep
      </Button>
    </form>
  );
}
