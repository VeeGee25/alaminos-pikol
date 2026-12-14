import { Container } from "@/components/layout/Container";
import { Icon } from "@/components/layout/Icon";
import { LinkButton } from "@/components/ui/Button";
import { MapArt } from "./art";
import { Eyebrow } from "./SectionHeading";

export function MapTeaser() {
  return (
    <section id="map" aria-labelledby="map-title" className="bg-surface py-12 md:py-14">
      <Container className="relative z-[2] grid items-center gap-8 md:grid-cols-[2fr_3fr] md:gap-12">
        <div className="flex flex-col items-start gap-4">
          <Eyebrow>Find us near you</Eyebrow>
          <h2 id="map-title" className="text-3xl font-extrabold tracking-tight text-primary-deep md:max-w-[13ch] md:text-4xl">
            Courts across Alaminos
          </h2>
          <p className="max-w-sm text-muted">Search for courts near your location and play at your preferred venue.</p>
          <LinkButton href="/map" className="mt-1">
            <Icon name="map" className="h-4 w-4" />
            Open the map
          </LinkButton>
        </div>
        <MapArt className="h-64 md:h-72" />
      </Container>
    </section>
  );
}
