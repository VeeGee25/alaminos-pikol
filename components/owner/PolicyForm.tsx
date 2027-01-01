"use client";

import { useActionState } from "react";
import type { FormState } from "@/lib/auth/actions";
import { keepInput, reachServer } from "@/lib/reach-server";
import { MarkSaved } from "@/components/owner/UnsavedGuard";
import { updateVenuePolicy } from "@/lib/owner/actions";
import { CUTOFF_OPTIONS, cutoffLabel, NO_CANCELLATION } from "@/lib/venues/constants";
import { FormError } from "@/components/ui/FormError";
import { FormMessages } from "@/components/ui/FormMessages";
import { Label } from "@/components/ui/Label";
import { Select } from "@/components/ui/Select";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { TextareaField } from "@/components/ui/Textarea";
import { venuePolicySchema } from "@/lib/validators/venue";
import { useLiveErrors } from "@/lib/hooks/useLiveErrors";

export function PolicyForm({ venueId, defaults }: { venueId: string; defaults: { cutoff: number; note: string } }) {
  const [result, action] = useActionState<FormState, FormData>((prev, fd) => reachServer(() => updateVenuePolicy(prev, fd), {}), {});
  const [state, check] = useLiveErrors(venuePolicySchema, result);
  const v = state.values;
  // An older custom value slots in by size; "No cancellation" stays last.
  const options = CUTOFF_OPTIONS.includes(defaults.cutoff)
    ? CUTOFF_OPTIONS
    : [...CUTOFF_OPTIONS.filter((h) => h >= 0), defaults.cutoff].sort((a, b) => a - b).concat(NO_CANCELLATION);
  return (
    <form onChange={check} onReset={keepInput} action={action} className="space-y-5" noValidate>
      <MarkSaved state={result} />
      <FormMessages state={state} />
      <input type="hidden" name="venue_id" value={venueId} />
      <div>
        <Label htmlFor="cancellation_cutoff_hours">Players can cancel</Label>
        <Select
          id="cancellation_cutoff_hours"
          name="cancellation_cutoff_hours"
          defaultValue={v?.cancellation_cutoff_hours ?? String(defaults.cutoff)}
        >
          {options.map((h) => (
            <option key={h} value={h}>
              {cutoffLabel(h)}
            </option>
          ))}
        </Select>
        <FormError message={state.fieldErrors?.cancellation_cutoff_hours?.[0]} />
      </div>
      <TextareaField
        name="cancellation_policy_note"
        label="Policy note (optional)"
        rows={3}
        placeholder="e.g. Down payments are non-refundable for no-shows. Rain-outs can be rebooked."
        hint="Shown to players before they book."
        defaultValue={v?.cancellation_policy_note ?? defaults.note}
        errors={state.fieldErrors?.cancellation_policy_note}
      />
      <SubmitButton pendingText="Saving…">Save policy</SubmitButton>
    </form>
  );
}
