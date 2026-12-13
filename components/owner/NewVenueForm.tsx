"use client";

import { useActionState } from "react";
import type { FormState } from "@/lib/auth/actions";
import { createVenue } from "@/lib/owner/actions";
import { Field } from "@/components/ui/Field";
import { FormMessages } from "@/components/ui/FormMessages";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { TextareaField } from "@/components/ui/Textarea";
import { BarangayInput } from "./BarangayInput";
import { LocationPicker } from "./LocationPicker";

export function NewVenueForm() {
  const [state, action] = useActionState<FormState, FormData>(createVenue, {});
  const v = state.values ?? {};
  return (
    <form action={action} className="space-y-5" noValidate>
      <FormMessages state={state} />
      <Field name="name" label="Venue name" required defaultValue={v.name} errors={state.fieldErrors?.name} />
      <BarangayInput defaultValue={v.barangay} errors={state.fieldErrors?.barangay} />
      <Field
        name="address"
        label="Street address"
        required
        placeholder="e.g. Quezon Ave. corner Rizal St."
        defaultValue={v.address}
        errors={state.fieldErrors?.address}
      />
      <Field
        name="contact_number"
        label="Venue contact number (optional)"
        type="tel"
        inputMode="tel"
        placeholder="0917 123 4567"
        defaultValue={v.contact_number}
        errors={state.fieldErrors?.contact_number}
      />
      <TextareaField
        name="description"
        label="Description (optional)"
        rows={4}
        placeholder="Surface, parking, what makes your courts great…"
        defaultValue={v.description}
        errors={state.fieldErrors?.description}
      />
      <LocationPicker
        required
        defaultLat={v.lat}
        defaultLng={v.lng}
        error={state.fieldErrors?.lat?.[0] ?? state.fieldErrors?.lng?.[0]}
      />
      <SubmitButton size="lg" fullWidth pendingText="Creating…">
        Create venue
      </SubmitButton>
      <p className="text-center text-xs text-muted">Your venue stays hidden until you publish it.</p>
    </form>
  );
}
