"use client";

import { useActionState } from "react";
import type { FormState } from "@/lib/auth/actions";
import { createCourt } from "@/lib/owner/actions";
import { Checkbox } from "@/components/ui/Checkbox";
import { Field } from "@/components/ui/Field";
import { FormMessages } from "@/components/ui/FormMessages";
import { SubmitButton } from "@/components/ui/SubmitButton";

export function AddCourtForm({ venueId, suggestedName }: { venueId: string; suggestedName: string }) {
  const [state, action] = useActionState<FormState, FormData>(createCourt, {});
  const v = state.values;
  return (
    <form action={action} className="space-y-4" noValidate>
      <FormMessages state={state} />
      <input type="hidden" name="venue_id" value={venueId} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field name="name" label="Court name" required defaultValue={v?.name ?? suggestedName} errors={state.fieldErrors?.name} />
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
      <SubmitButton variant="secondary" pendingText="Adding…">
        Add court
      </SubmitButton>
    </form>
  );
}
