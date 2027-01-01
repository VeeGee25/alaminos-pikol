"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/layout/Icon";
import { LinkButton } from "@/components/ui/Button";
import { cn } from "@/lib/cn";
import { peso } from "@/lib/schedule";
import { directionsUrl } from "@/lib/venues/constants";

const AllVenuesLeaflet = dynamic(() => import("./AllVenuesLeaflet"), {
  ssr: false,
  loading: () => <div className="h-full w-full animate-pulse bg-border/50" />,
});

export interface MapVenue {
  id: string;
  name: string;
  slug: string;
  barangay: string;
  lat: number;
  lng: number;
  courtCount: number;
  minRate: number | null;
  coverUrl: string | null;
  tags: string[];
}

/** Map of every venue with a list beside it; a pin or list item opens a preview card. */
export function VenuesMap({ venues, showList = true, tapToUse = false, className }: { venues: MapVenue[]; showList?: boolean; tapToUse?: boolean; className?: string }) {
  // In a long page, the map ignores swipes and the wheel until it is asked for.
  const [active, setActive] = useState(!tapToUse);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = venues.find((v) => v.id === selectedId) ?? null;
  // Leaflet is only fetched once the map is close to the viewport.
  const mapRef = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = mapRef.current;
    if (!el || near) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setNear(true);
          io.disconnect();
        }
      },
      { rootMargin: "400px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [near]);

  // Once scrolled away, the teaser map stops taking swipes again.
  useEffect(() => {
    const el = mapRef.current;
    if (!el || !tapToUse) return;
    const io = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) setActive(false);
    });
    io.observe(el);
    return () => io.disconnect();
  }, [tapToUse]);

  return (
    <div className={cn("grid gap-4", showList && "lg:grid-cols-[minmax(0,1fr)_20rem]")}>
      <div className={cn("relative h-[60vh] min-h-80 overflow-hidden rounded-card border border-border", className)} role="region" aria-label="Map of venues" ref={mapRef} tabIndex={-1}>
        <p role="status" className="sr-only">
          {tapToUse && active ? "Map is active" : ""}
        </p>
        {near ? (
          <AllVenuesLeaflet venues={venues} selectedId={selectedId} onSelect={setSelectedId} />
        ) : (
          <div className="h-full w-full animate-pulse bg-border/50" />
        )}
        {!active && (
          <button
            type="button"
            onClick={() => {
              setActive(true);
              // The button goes away: keep the keyboard's place on the map.
              mapRef.current?.focus({ preventScroll: true });
            }}
            className="absolute inset-0 z-10 flex items-end justify-center pb-8"
          >
            <span className="inline-flex min-h-11 items-center rounded-xl bg-surface px-5 text-sm font-semibold text-primary shadow-lg">
              Explore the map
            </span>
          </button>
        )}
        {selected && (
          <div className="absolute inset-x-3 bottom-3 z-10 sm:left-auto sm:w-80">
            <article aria-live="polite" className="overflow-hidden rounded-card border border-border bg-surface shadow-xl">
              {selected.coverUrl && !tapToUse && (
                <div className="relative h-28 overflow-hidden bg-primary-light">
                  {/* A blurred copy fills the frame, so logos are never cropped. */}
                  {/* eslint-disable-next-line @next/next/no-img-element -- static or storage-hosted venue photo */}
                  <img src={selected.coverUrl} alt="" className="absolute inset-0 h-full w-full scale-110 object-cover blur-lg" />
                  {/* eslint-disable-next-line @next/next/no-img-element -- static or storage-hosted venue photo */}
                  <img src={selected.coverUrl} alt="" className="relative h-full w-full object-contain" />
                </div>
              )}
              <div className="space-y-2 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="font-bold">{selected.name}</h2>
                    <p className="text-sm text-muted">
                      {selected.barangay} · {selected.courtCount} {selected.courtCount === 1 ? "court" : "courts"}
                      {selected.minRate !== null && <> · from {peso(selected.minRate)}/hr</>}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedId(null)}
                    className="-mr-2 -mt-2 min-h-11 min-w-11 rounded-full text-xl text-muted hover:bg-primary-light"
                    aria-label="Close preview"
                  >
                    ×
                  </button>
                </div>
                {selected.tags.length > 0 && !tapToUse && (
                  <ul className="flex flex-wrap gap-1.5">
                    {selected.tags.map((t) => (
                      <li key={t} className="rounded-full bg-primary-light px-2.5 py-0.5 text-xs font-medium text-primary">
                        {t}
                      </li>
                    ))}
                  </ul>
                )}
                <div className="flex flex-wrap gap-2 pt-1">
                  <LinkButton href={`/venues/${selected.slug}`} className="flex-1">
                    View venue
                  </LinkButton>
                  <LinkButton href={`/search?venue=${selected.id}`} variant="secondary" className="flex-1">
                    Find a court
                  </LinkButton>
                  {!tapToUse && (
                  <LinkButton external
                    href={directionsUrl(selected.lat, selected.lng)}
                    target="_blank"
                    rel="noreferrer"
                    variant="secondary" className="w-full"
                  >
                    <Icon name="pin" className="h-4 w-4" />
                    Directions ↗
                  </LinkButton>
                  )}
                </div>
              </div>
            </article>
          </div>
        )}
      </div>

      {showList && (
      <div className="space-y-2">
        <h2 className="text-sm font-semibold text-muted">
          {venues.length} {venues.length === 1 ? "venue" : "venues"}
        </h2>
        <ul className="space-y-2 lg:max-h-[calc(60vh-1.75rem)] lg:overflow-y-auto lg:pr-1">
          {venues.map((v) => (
            <li key={v.id}>
              <button
                type="button"
                aria-pressed={v.id === selectedId}
                onClick={() => setSelectedId(v.id)}
                className={cn(
                  "flex w-full items-center gap-3 rounded-xl border p-3 text-left transition-colors",
                  v.id === selectedId ? "border-primary bg-primary-light/60" : "border-border bg-surface hover:border-primary/50",
                )}
              >
                <Icon name="pin" className={cn("h-5 w-5 shrink-0", v.id === selectedId ? "text-primary" : "text-muted")} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{v.name}</span>
                  <span className="block text-sm text-muted">
                    {v.barangay}
                    {v.minRate !== null && <> · from {peso(v.minRate)}/hr</>}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
      )}
    </div>
  );
}
