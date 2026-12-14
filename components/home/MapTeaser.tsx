import Link from "next/link";
import { Container } from "@/components/layout/Container";
import { Icon } from "@/components/layout/Icon";
import { buttonClasses } from "@/components/ui/Button";
import { MapArt } from "./art";
import { Eyebrow } from "./SectionHeading";

export function MapTeaser() {
  return (
    <section id="map" aria-labelledby="map-title" className="py-20 md:py-24">
      <Container className="relative z-[2]">
        <div className="grid overflow-hidden rounded-[2rem] border border-border bg-surface shadow-sm md:grid-cols-2">
          <div className="flex flex-col justify-center gap-5 p-8 md:p-12">
            <Eyebrow>Map</Eyebrow>
            <h2 id="map-title" className="text-3xl font-extrabold tracking-tight md:text-4xl">
              Find the court closest to you
            </h2>
            <p className="text-muted">
              Every venue in Alaminos City on one map, with directions, amenities and today&apos;s open hours.
            </p>
            <Link href="/map" className={buttonClasses({ className: "self-start" })}>
              <Icon name="map" className="h-4 w-4" />
              Open the map
            </Link>
          </div>
          <div className="relative min-h-64 border-t border-border md:border-l md:border-t-0">
            <MapArt className="absolute inset-0" />
          </div>
        </div>
      </Container>
    </section>
  );
}
