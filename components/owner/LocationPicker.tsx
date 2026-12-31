"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { FormError } from "@/components/ui/FormError";
import type { LatLng } from "@/components/venues/LeafletMap";

const LeafletMap = dynamic(() => import("@/components/venues/LeafletMap"), {
  ssr: false,
  loading: () => <div className="h-full w-full animate-pulse rounded-card bg-border/50" />,
});

/** "16.155" → 16.155; anything else → null. */
function coord(v: string | number | null | undefined): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

/**
 * Venue pin picker: tap the map or use the device location, drag to
 * fine-tune. Submits as hidden `lat` / `lng` fields (empty when no pin).
 */
export function LocationPicker({
  defaultLat,
  defaultLng,
  error,
  required = false,
  audience = "owner",
}: {
  defaultLat?: string | number | null;
  defaultLng?: string | number | null;
  error?: string;
  required?: boolean;
  audience?: "owner" | "admin";
}) {
  const lat0 = coord(defaultLat);
  const lng0 = coord(defaultLng);
  const [point, setPoint] = useState<LatLng | null>(lat0 !== null && lng0 !== null ? { lat: lat0, lng: lng0 } : null);
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);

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
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">
        Location on the map{required && <span className="text-error"> *</span>}
      </legend>
      <input type="hidden" name="lat" value={point ? point.lat.toFixed(6) : ""} />
      <input type="hidden" name="lng" value={point ? point.lng.toFixed(6) : ""} />
      <p className="max-w-prose text-xs text-muted">
        Tap the map to drop the pin on {audience === "admin" ? "the venue" : "your courts"}, then drag it to fine-tune.{" "}
        {audience === "owner" && "Standing at the courts? Use your current location. "}Players see this pin on the court map
        and use it for directions.
      </p>
      <div className="h-72 overflow-hidden rounded-card border border-border">
        <LeafletMap value={point} onPick={setPoint} className="h-full" label="Pick the venue location" />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" onClick={useMyLocation} disabled={locating}>
          {locating ? "Locating…" : audience === "admin" ? "I'm at the venue: use my location" : "Use my current location"}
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
      <FormError message={geoError ?? error} />
    </fieldset>
  );
}
