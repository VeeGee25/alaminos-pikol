import { Suspense } from "react";
import { Reveal } from "./Reveal";
import { Container } from "@/components/layout/Container";
import { VenuesMap } from "@/components/venues/VenuesMap";
import { getMapVenues } from "@/lib/venues/map";

async function TeaserMap() {
  const venues = await getMapVenues().catch(() => null);
  if (!venues) return <p className="text-muted">We couldn&apos;t load the map. Refresh to try again.</p>;
  if (venues.length === 0) return <p className="text-muted">No venues are on the map yet. Check back soon.</p>;
  return <VenuesMap venues={venues} showList={false} tapToUse className="h-[22rem] md:h-[30rem]" />;
}

export function MapTeaser() {
  return (
    <section id="map" aria-labelledby="map-title" className="bg-surface py-12 md:py-14">
      <Reveal>
      <Container className="relative z-[2] grid items-center gap-8 md:grid-cols-[2fr_3fr] md:gap-12">
        <div className="flex flex-col items-start gap-4">
          <h2 id="map-title" className="text-4xl font-extrabold tracking-tight text-primary-deep md:max-w-[13ch] md:text-5xl">
            Courts across Alaminos
          </h2>
          <p className="max-w-sm text-muted">Tap a pin to see the court details and play at your preferred venue.</p>
        </div>
        <Suspense fallback={<div aria-hidden="true" className="h-[22rem] animate-pulse md:h-[30rem] rounded-card bg-border/40" />}>
          <TeaserMap />
        </Suspense>
      </Container>
      </Reveal>
    </section>
  );
}
