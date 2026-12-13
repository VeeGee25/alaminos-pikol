"use client";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useEffect, useRef } from "react";
import { ALAMINOS_CENTER } from "@/lib/config";
import { TILE_ATTRIBUTION, TILE_URL } from "./LeafletMap";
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

/**
 * All venues as pins. Fits every pin when the map is created and flies to the
 * selected venue when it changes. Plain Leaflet, created on mount and removed
 * on unmount (see LeafletMap). Client-only: load through next/dynamic.
 */
export default function AllVenuesLeaflet({
  venues,
  selectedId,
  onSelect,
}: {
  venues: MapVenue[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const el = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersRef = useRef(new Map<string, L.Marker>());
  const onSelectRef = useRef(onSelect);
  useEffect(() => {
    onSelectRef.current = onSelect;
  });

  // The map and one marker per venue.
  useEffect(() => {
    if (!el.current) return;
    const map = L.map(el.current, { scrollWheelZoom: true }).setView([ALAMINOS_CENTER.lat, ALAMINOS_CENTER.lng], 13);
    L.tileLayer(TILE_URL, { attribution: TILE_ATTRIBUTION }).addTo(map);
    const markers = new Map<string, L.Marker>();
    for (const v of venues) {
      const marker = L.marker([v.lat, v.lng], { icon: pin, title: v.name, alt: v.name })
        .on("click", () => onSelectRef.current(v.id))
        .addTo(map);
      markers.set(v.id, marker);
    }
    if (venues.length === 1) map.setView([venues[0].lat, venues[0].lng], 15);
    else if (venues.length > 1) {
      map.fitBounds(L.latLngBounds(venues.map((v) => [v.lat, v.lng])), { padding: [40, 40], maxZoom: 15 });
    }
    mapRef.current = map;
    markersRef.current = markers;
    return () => {
      map.remove();
      mapRef.current = null;
      markersRef.current = new Map();
    };
  }, [venues]);

  // Highlight the selected venue and fly to it.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    for (const [id, marker] of markersRef.current) {
      const active = id === selectedId;
      marker.setIcon(active ? activePin : pin);
      marker.setZIndexOffset(active ? 1000 : 0);
    }
    const selected = venues.find((v) => v.id === selectedId);
    if (!selected) return;
    const zoom = Math.max(map.getZoom(), 14);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) map.setView([selected.lat, selected.lng], zoom);
    else map.flyTo([selected.lat, selected.lng], zoom, { duration: 0.6 });
  }, [venues, selectedId]);

  return <div ref={el} className="h-full w-full" />;
}
