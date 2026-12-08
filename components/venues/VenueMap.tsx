"use client";

import dynamic from "next/dynamic";

const LeafletMap = dynamic(() => import("./LeafletMap"), {
  ssr: false,
  loading: () => <div className="h-full w-full animate-pulse rounded-card bg-border/50" />,
});

/** Read-only venue location map. */
export function VenueMap({ lat, lng, name }: { lat: number; lng: number; name: string }) {
  return (
    <div className="h-64 overflow-hidden rounded-card border border-border">
      <LeafletMap value={{ lat, lng }} className="h-full" label={`Map showing ${name}`} />
    </div>
  );
}
