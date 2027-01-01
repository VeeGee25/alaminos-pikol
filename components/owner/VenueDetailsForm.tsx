"use client";

import { useActionState } from "react";
import type { FormState } from "@/lib/auth/actions";
import { keepInput, reachServer } from "@/lib/reach-server";
import { MarkSaved } from "@/components/owner/UnsavedGuard";
import { updateVenueDetails } from "@/lib/owner/actions";
import { formatPhMobile } from "@/lib/validators/profile";
import { AMENITIES } from "@/lib/venues/constants";
import type { VenueRow } from "@/lib/venues/queries";
import { Checkbox } from "@/components/ui/Checkbox";
import { Field } from "@/components/ui/Field";
import { FormMessages } from "@/components/ui/FormMessages";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { TextareaField } from "@/components/ui/Textarea";
import { BarangayInput } from "./BarangayInput";
import { LocationPicker } from "./LocationPicker";
import { venueDetailsSchema } from "@/lib/validators/venue";
import { useLiveErrors } from "@/lib/hooks/useLiveErrors";

type Venue = Pick<
  VenueRow,
  "id" | "name" | "barangay" | "address" | "contact_number" | "description" | "amenities" | "lat" | "lng"
>;

export function VenueDetailsForm({ venue }: { venue: Venue }) {
  const [result, action] = useActionState<FormState, FormData>((prev, fd) => reachServer(() => updateVenueDetails(prev, fd), {}), {});
  const [state, check] = useLiveErrors(venueDetailsSchema, result, { read: (data) => ({ ...Object.fromEntries(data), amenities: data.getAll("amenities") }) });
  const v = state.values;

  return (
    <form onChange={check} onReset={keepInput} action={action} className="space-y-5" noValidate>
      <MarkSaved state={result} />
      <FormMessages state={state} />
      <input type="hidden" name="venue_id" value={venue.id} />

      <div className="grid gap-6 xl:grid-cols-2">
        <div className="min-w-0 space-y-5">
      <div className="grid gap-5 sm:grid-cols-2">
        <Field name="name" label="Venue name *" required defaultValue={v?.name ?? venue.name} errors={state.fieldErrors?.name} />
        <BarangayInput defaultValue={v?.barangay ?? venue.barangay} errors={state.fieldErrors?.barangay} />
      </div>
      <Field
        name="address"
        label="Street address (optional)"
        defaultValue={v?.address ?? venue.address}
        errors={state.fieldErrors?.address}
      />
      <Field
        name="contact_number"
        label="Venue contact number (optional)"
        type="tel"
        inputMode="tel"
        placeholder="0917 123 4567"
        defaultValue={v?.contact_number ?? formatPhMobile(venue.contact_number)}
        errors={state.fieldErrors?.contact_number}
      />
      <TextareaField
        name="description"
        label="Description (optional)"
        rows={4}
        defaultValue={v?.description ?? venue.description ?? ""}
        errors={state.fieldErrors?.description}
      />

        </div>
        <div className="min-w-0">
      <LocationPicker
        defaultLat={v ? v.lat : venue.lat}
        defaultLng={v ? v.lng : venue.lng}
        error={state.fieldErrors?.lat?.[0] ?? state.fieldErrors?.lng?.[0]}
      />
        </div>
      </div>

      <fieldset>
        <legend className="mb-1 text-sm font-medium">Amenities</legend>
        <div className="grid grid-cols-2 gap-x-4 sm:grid-cols-4">
          {AMENITIES.map((a) => (
            <Checkbox
              key={a.key}
              name="amenities"
              value={a.key}
              label={a.label}
              defaultChecked={venue.amenities.includes(a.key)}
            />
          ))}
        </div>
      </fieldset>

      <SubmitButton pendingText="Saving…">Save details</SubmitButton>
    </form>
  );
}
