"use client";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { MapContainer, Marker, TileLayer, useMapEvents } from "react-leaflet";
import { ALAMINOS_CENTER } from "@/lib/config";

const pin = L.divIcon({
  className: "",
  html: '<div class="map-pin" aria-hidden="true"></div>',
  iconSize: [28, 36],
  iconAnchor: [14, 36],
});

export interface LatLng {
  lat: number;
  lng: number;
}

function ClickToPick({ onPick }: { onPick: (p: LatLng) => void }) {
  useMapEvents({
    click(e) {
      onPick({ lat: e.latlng.lat, lng: e.latlng.lng });
    },
  });
  return null;
}

/**
 * OpenStreetMap view. Pass `onPick` for a picker (click/tap or drag the pin);
 * leave it out for a read-only map. Client-only: load through next/dynamic.
 */
export default function LeafletMap({
  value,
  onPick,
  zoom = 15,
  className,
  label,
}: {
  value: LatLng | null;
  onPick?: (p: LatLng) => void;
  zoom?: number;
  className?: string;
  label: string;
}) {
  const center = value ?? ALAMINOS_CENTER;
  return (
    <div className={className} role="region" aria-label={label}>
      <MapContainer
        center={[center.lat, center.lng]}
        zoom={value ? zoom : 13}
        scrollWheelZoom={false}
        className="h-full w-full rounded-card"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {value && (
          <Marker
            position={[value.lat, value.lng]}
            icon={pin}
            draggable={!!onPick}
            eventHandlers={
              onPick
                ? {
                    dragend(e) {
                      const p = (e.target as L.Marker).getLatLng();
                      onPick({ lat: p.lat, lng: p.lng });
                    },
                  }
                : undefined
            }
          />
        )}
        {onPick && <ClickToPick onPick={onPick} />}
      </MapContainer>
    </div>
  );
}
