"use client";

import { useActionState, useState } from "react";
import type { FormState } from "@/lib/auth/actions";
import { createCourt } from "@/lib/owner/actions";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { Field } from "@/components/ui/Field";
import { FormMessages } from "@/components/ui/FormMessages";
import { SubmitButton } from "@/components/ui/SubmitButton";

export function AddCourtForm({ venueId, suggestedName }: { venueId: string; suggestedName: string }) {
  const [open, setOpen] = useState(false);
  // Close the form once the court is added; it appears in the list and the owner carries on.
  const [state, action] = useActionState<FormState, FormData>(async (prev, fd) => {
    const result = await createCourt(prev, fd);
    if (result.message) setOpen(false);
    return result;
  }, {});
  const v = state.values;

  if (!open) {
    return (
      <Button fullWidth onClick={() => setOpen(true)}>
        + Add court
      </Button>
    );
  }

  return (
    <form action={action} className="space-y-4 rounded-xl bg-background p-4" noValidate>
      <p className="text-sm font-semibold">Add a court</p>
      <FormMessages state={state} />
      <input type="hidden" name="venue_id" value={venueId} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          name="name"
          label="Court name"
          required
          autoFocus
          defaultValue={v?.name ?? suggestedName}
          errors={state.fieldErrors?.name}
        />
        <Field
          name="surface"
          label="Surface (optional)"
          placeholder="e.g. Acrylic, concrete"
          defaultValue={v?.surface}
          errors={state.fieldErrors?.surface}
        />
      </div>
      <div className="flex flex-wrap gap-x-6">
        <Checkbox name="is_indoor" label="Indoor / covered" />
        <Checkbox name="has_lights" label="Has lights for night play" />
      </div>
      <div className="flex flex-wrap gap-2">
        <SubmitButton variant="secondary" pendingText="Adding…">
          Add court
        </SubmitButton>
        <Button variant="ghost" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
