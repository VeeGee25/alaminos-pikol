"use client";

import { useActionState, type ReactNode } from "react";
import type { FormState } from "@/lib/auth/actions";
import { keepInput, reachServer } from "@/lib/reach-server";
import { MarkSaved, UnsavedGuard } from "@/components/owner/UnsavedGuard";
import { createVenue } from "@/lib/owner/actions";
import { Field } from "@/components/ui/Field";
import { FormMessages } from "@/components/ui/FormMessages";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { TextareaField } from "@/components/ui/Textarea";
import { BarangayInput } from "./BarangayInput";
import { LocationPicker } from "./LocationPicker";
import { venueCreateSchema } from "@/lib/validators/venue";
import { useLiveErrors } from "@/lib/hooks/useLiveErrors";

interface Props {
  /** Admins pass their own action to create the venue for an owner. */
  submit?: (prev: FormState, fd: FormData) => Promise<FormState>;
  /** Extra first field, such as the owner picker. */
  children?: (state: FormState) => ReactNode;
  note?: string;
  /** Admins fill this in for someone else, so the wording changes. */
  audience?: "owner" | "admin";
}

export function NewVenueForm({ submit = createVenue, children, note = "Your venue stays hidden until you publish it.", audience = "owner" }: Props) {
  const [result, action] = useActionState<FormState, FormData>((prev, fd) => reachServer(() => submit(prev, fd), {}), {});
  const [state, check] = useLiveErrors(venueCreateSchema, result);
  const v = state.values ?? {};
  return (
    <div data-venue-save="">
    <UnsavedGuard />
    <form onChange={check} onReset={keepInput} action={action} className="space-y-5" noValidate>
      <MarkSaved state={result} />
      <FormMessages state={state} />
      {children?.(state)}
      <Field name="name" label="Venue name *" required defaultValue={v.name} errors={state.fieldErrors?.name} />
      <BarangayInput defaultValue={v.barangay} errors={state.fieldErrors?.barangay} />
      <Field
        name="address"
        label="Street address (optional)"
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
        placeholder={audience === "admin" ? "Surface, parking, what stands out…" : "Surface, parking, what makes your courts great…"}
        defaultValue={v.description}
        errors={state.fieldErrors?.description}
      />
      <LocationPicker
        required
        audience={audience}
        defaultLat={v.lat}
        defaultLng={v.lng}
        error={state.fieldErrors?.lat?.[0] ?? state.fieldErrors?.lng?.[0]}
      />
      <SubmitButton size="lg" fullWidth pendingText="Creating…">
        Create venue
      </SubmitButton>
      <p className="text-center text-xs text-muted">{note}</p>
    </form>
    </div>
  );
}
