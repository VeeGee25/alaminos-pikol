"use client";

import dynamic from "next/dynamic";
import { useActionState, useState } from "react";
import type { FormState } from "@/lib/auth/actions";
import { updateVenueDetails } from "@/lib/owner/actions";
import { AMENITIES } from "@/lib/venues/constants";
import type { VenueRow } from "@/lib/venues/queries";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { Field } from "@/components/ui/Field";
import { FormError } from "@/components/ui/FormError";
import { FormMessages } from "@/components/ui/FormMessages";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { TextareaField } from "@/components/ui/Textarea";
import type { LatLng } from "@/components/venues/LeafletMap";
import { BarangayInput } from "./BarangayInput";

const LeafletMap = dynamic(() => import("@/components/venues/LeafletMap"), {
  ssr: false,
  loading: () => <div className="h-full w-full animate-pulse rounded-card bg-border/50" />,
});

type Venue = Pick<
  VenueRow,
  "id" | "name" | "barangay" | "address" | "contact_number" | "description" | "amenities" | "lat" | "lng"
>;

export function VenueDetailsForm({ venue }: { venue: Venue }) {
  const [state, action] = useActionState<FormState, FormData>(updateVenueDetails, {});
  const [point, setPoint] = useState<LatLng | null>(
    venue.lat !== null && venue.lng !== null ? { lat: venue.lat, lng: venue.lng } : null,
  );
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);
  const v = state.values;

  function useMyLocation() {
    if (!navigator.geolocation) {
      setGeoError("Your browser can't share its location. Tap the map instead.");
      return;
    }
    setLocating(true);
    setGeoError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setPoint({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setLocating(false);
      },
      () => {
        setGeoError("Couldn't get your location. Tap the map instead.");
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  return (
    <form action={action} className="space-y-5" noValidate>
      <FormMessages state={state} />
      <input type="hidden" name="venue_id" value={venue.id} />
      <input type="hidden" name="lat" value={point ? point.lat.toFixed(6) : ""} />
      <input type="hidden" name="lng" value={point ? point.lng.toFixed(6) : ""} />

      <div className="grid gap-5 sm:grid-cols-2">
        <Field name="name" label="Venue name" required defaultValue={v?.name ?? venue.name} errors={state.fieldErrors?.name} />
        <BarangayInput defaultValue={v?.barangay ?? venue.barangay} errors={state.fieldErrors?.barangay} />
      </div>
      <Field
        name="address"
        label="Street address"
        required
        defaultValue={v?.address ?? venue.address}
        errors={state.fieldErrors?.address}
      />
      <Field
        name="contact_number"
        label="Venue contact number (optional)"
        type="tel"
        inputMode="tel"
        placeholder="0917 123 4567"
        defaultValue={v?.contact_number ?? venue.contact_number ?? ""}
        errors={state.fieldErrors?.contact_number}
      />
      <TextareaField
        name="description"
        label="Description (optional)"
        rows={4}
        defaultValue={v?.description ?? venue.description ?? ""}
        errors={state.fieldErrors?.description}
      />

      <fieldset>
        <legend className="mb-1 text-sm font-medium">Amenities</legend>
        <div className="grid grid-cols-2 gap-x-4 sm:grid-cols-3">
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

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Location on the map</legend>
        <p className="text-xs text-muted">
          Tap the map to drop the pin on your courts, then drag it to fine-tune. Players use this for directions.
        </p>
        <div className="h-72 overflow-hidden rounded-card border border-border">
          <LeafletMap value={point} onPick={setPoint} className="h-full" label="Pick the venue location" />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" onClick={useMyLocation} disabled={locating}>
            {locating ? "Locating…" : "Use my current location"}
          </Button>
          {point && (
            <>
              <span className="text-xs text-muted">
                {point.lat.toFixed(5)}, {point.lng.toFixed(5)}
              </span>
              <Button variant="ghost" onClick={() => setPoint(null)}>
                Clear pin
              </Button>
            </>
          )}
        </div>
        <FormError message={geoError ?? state.fieldErrors?.lat?.[0] ?? state.fieldErrors?.lng?.[0]} />
      </fieldset>

      <SubmitButton pendingText="Saving…">Save details</SubmitButton>
    </form>
  );
}
