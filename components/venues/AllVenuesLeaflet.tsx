"use client";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useEffect, useRef } from "react";
import { MapContainer, Marker, TileLayer, useMap } from "react-leaflet";
import { ALAMINOS_CENTER } from "@/lib/config";
import type { MapVenue } from "./VenuesMap";

function makePin(active: boolean) {
  return L.divIcon({
    className: "",
    html: `<div class="map-pin${active ? " map-pin--active" : ""}" aria-hidden="true"></div>`,
    iconSize: [28, 36],
    iconAnchor: [14, 36],
  });
}
const pin = makePin(false);
const activePin = makePin(true);

/** Fit all pins once; fly to the selected venue when it changes. */
function FitAndFly({ venues, selected }: { venues: MapVenue[]; selected: MapVenue | null }) {
  const map = useMap();
  const fitted = useRef(false);

  useEffect(() => {
    if (fitted.current || venues.length === 0) return;
    fitted.current = true;
    if (venues.length === 1) map.setView([venues[0].lat, venues[0].lng], 15);
    else map.fitBounds(L.latLngBounds(venues.map((v) => [v.lat, v.lng])), { padding: [40, 40], maxZoom: 15 });
  }, [map, venues]);

  useEffect(() => {
    if (!selected) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const zoom = Math.max(map.getZoom(), 14);
    if (reduce) map.setView([selected.lat, selected.lng], zoom);
    else map.flyTo([selected.lat, selected.lng], zoom, { duration: 0.6 });
  }, [map, selected]);

  return null;
}

/** All venues as pins. Client-only: load through next/dynamic. */
export default function AllVenuesLeaflet({
  venues,
  selectedId,
  onSelect,
}: {
  venues: MapVenue[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const selected = venues.find((v) => v.id === selectedId) ?? null;
  return (
    <MapContainer center={[ALAMINOS_CENTER.lat, ALAMINOS_CENTER.lng]} zoom={13} scrollWheelZoom className="h-full w-full">
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <FitAndFly venues={venues} selected={selected} />
      {venues.map((v) => (
        <Marker
          key={v.id}
          position={[v.lat, v.lng]}
          icon={v.id === selectedId ? activePin : pin}
          title={v.name}
          alt={v.name}
          zIndexOffset={v.id === selectedId ? 1000 : 0}
          eventHandlers={{ click: () => onSelect(v.id) }}
        />
      ))}
    </MapContainer>
  );
}
