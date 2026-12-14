import Link from "next/link";
import { Suspense } from "react";
import { Container } from "@/components/layout/Container";
import { Icon } from "@/components/layout/Icon";
import { VenueCard, VenueGridSkeleton } from "@/components/venues/VenueCard";
import { getVenueSummaries } from "@/lib/venues/queries";
import { SectionHeading } from "./SectionHeading";

/** Four cards a row on wide screens; two full rows at most. */
const GRID = "sm:grid-cols-2 lg:grid-cols-4";

async function FeaturedVenues() {
  const venues = await getVenueSummaries(8);
  if (venues.length === 0) {
    return (
      <p className="rounded-card border border-dashed border-border p-8 text-center text-muted">
        Venues appear here as court owners join. Own a court?{" "}
        <Link href="/owner/apply" className="font-semibold text-primary hover:underline">
          List it
        </Link>
        .
      </p>
    );
  }
  return (
    <ul className={`grid gap-5 ${GRID}`}>
      {venues.map((v) => (
        <li key={v.id}>
          <VenueCard venue={v} />
        </li>
      ))}
    </ul>
  );
}

export function CourtsShowcase() {
  return (
    <section id="courts" aria-labelledby="courts-title" className="py-20 md:py-24">
      <Container className="relative z-[2] space-y-10">
        <SectionHeading
          id="courts-title"
          eyebrow="Courts"
          title="Courts around Alaminos"
          description="Indoor halls, seaside courts and lit night courts. See rates and hours before you go."
          action={
            <Link
              href="/venues"
              className="group inline-flex min-h-11 items-center gap-1.5 self-start text-sm font-semibold text-primary md:self-auto"
            >
              View all venues
              <Icon name="arrowRight" className="h-4 w-4 motion-safe:transition-transform motion-safe:group-hover:translate-x-0.5" />
            </Link>
          }
        />
        <Suspense fallback={<VenueGridSkeleton count={4} className={GRID} />}>
          <FeaturedVenues />
        </Suspense>
      </Container>
    </section>
  );
}
