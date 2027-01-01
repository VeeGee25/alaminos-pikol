"use client";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useEffect, useRef } from "react";
import { ALAMINOS_CENTER } from "@/lib/config";

export const TILE_URL = "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";
export const TILE_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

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

/**
 * OpenStreetMap view. Pass `onPick` for a picker (click/tap or drag the pin);
 * leave it out for a read-only map. Client-only: load through next/dynamic.
 *
 * Plain Leaflet rather than react-leaflet: the map is created on mount and
 * removed on unmount, so React re-running effects (Strict Mode in dev, pages
 * kept alive by Cache Components) always gets a fresh map instead of reusing
 * a destroyed one.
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
  const el = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const latest = useRef({ value, onPick });
  useEffect(() => {
    latest.current = { value, onPick };
  });
  const picker = !!onPick;

  // The map itself.
  useEffect(() => {
    if (!el.current) return;
    const start = latest.current.value;
    const center = start ?? ALAMINOS_CENTER;
    const map = L.map(el.current, { scrollWheelZoom: false, dragging: picker || !L.Browser.mobile }).setView([center.lat, center.lng], start ? zoom : 13);
    L.tileLayer(TILE_URL, { attribution: TILE_ATTRIBUTION }).addTo(map);
    if (picker) map.on("click", (e: L.LeafletMouseEvent) => latest.current.onPick?.({ lat: e.latlng.lat, lng: e.latlng.lng }));
    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, [picker, zoom]);

  // The pin follows `value`; bring it into view when it moves off-screen (e.g. "use my location").
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (!value) {
      markerRef.current?.remove();
      markerRef.current = null;
      return;
    }
    if (!markerRef.current) {
      const marker = L.marker([value.lat, value.lng], { icon: pin, draggable: picker, keyboard: picker, interactive: picker }).addTo(map);
      if (picker) {
        marker.on("dragend", () => {
          const p = marker.getLatLng();
          latest.current.onPick?.({ lat: p.lat, lng: p.lng });
        });
      }
      markerRef.current = marker;
    } else {
      markerRef.current.setLatLng([value.lat, value.lng]);
    }
    if (!map.getBounds().contains([value.lat, value.lng])) {
      map.setView([value.lat, value.lng], Math.max(map.getZoom(), zoom));
    }
  }, [value, picker, zoom]);

  return (
    <div className={className} role="region" aria-label={label}>
      <div ref={el} className="h-full w-full rounded-card" />
    </div>
  );
}
