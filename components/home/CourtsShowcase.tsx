import Link from "next/link";
import { Suspense } from "react";
import { Reveal } from "./Reveal";
import { Container } from "@/components/layout/Container";
import { Icon } from "@/components/layout/Icon";
import { formatRating } from "@/lib/reviews/display";
import { peso } from "@/lib/schedule";
import { venuePhotoUrl } from "@/lib/storage";
import { getVenueSummaries, type VenueSummary } from "@/lib/venues/queries";
import { LinkButton } from "@/components/ui/Button";
import { MapTeaser } from "./MapTeaser";
import { SectionHeading } from "./SectionHeading";

const GRID = "grid gap-5 sm:grid-cols-2 lg:grid-cols-3";
const CARD = "overflow-hidden rounded-card border border-border/60 bg-surface shadow-md";
const PHOTO = "aspect-[16/10] rounded-card";

/** The three best-rated venues; ties go to the one with more reviews, then by name. */
function popular(venues: VenueSummary[]): VenueSummary[] {
  return [...venues]
    .sort((a, b) => (b.avg_rating ?? -1) - (a.avg_rating ?? -1) || (b.review_count ?? 0) - (a.review_count ?? 0))
    .slice(0, 3);
}

/** `wide`: a lone venue lies across the row instead of leaving most of it empty. */
function FeaturedCard({ venue: v, wide }: { venue: VenueSummary; wide: boolean }) {
  const rating = formatRating(v.avg_rating);
  return (
    <article className={`group relative h-full ${CARD} ${wide && v.cover_path ? "lg:grid lg:grid-cols-2 lg:items-center" : ""} hover:shadow-lg motion-safe:transition motion-safe:hover:-translate-y-1`}>
      {v.cover_path ? (
        <div className={`relative overflow-hidden bg-primary-light ${PHOTO}`}>
            {/* A blurred copy fills the frame, so logos are never cropped. */}
            {/* eslint-disable-next-line @next/next/no-img-element -- static or storage-hosted venue photo */}
            <img src={venuePhotoUrl(v.cover_path)} alt="" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full scale-110 object-cover blur-lg" />
            {/* eslint-disable-next-line @next/next/no-img-element -- static or storage-hosted venue photo */}
            <img
              src={venuePhotoUrl(v.cover_path)}
              alt=""
              loading="lazy"
              decoding="async"
              className="absolute inset-0 h-full w-full object-contain motion-safe:transition-transform motion-safe:duration-500 motion-safe:group-hover:scale-105"
            />
        </div>
      ) : (
        // No photo: a small mark instead of a large empty tile.
        <div className="ml-5 mt-4 flex h-11 w-11 items-center justify-center rounded-xl bg-primary-light text-primary">
          <Icon name="store" className="h-6 w-6" />
        </div>
      )}
      <div className="px-5 py-4">
        <h3 className="text-lg font-bold text-primary-deep">
          <Link href={`/venues/${v.slug}`} className="after:absolute after:inset-0">
            {v.name}
          </Link>
        </h3>
        <p className="mt-1 flex items-center gap-1.5 text-sm text-muted">
          <Icon name="pin" className="h-4 w-4 shrink-0 text-leaf" />
          {v.barangay}, Alaminos City
        </p>
        <div className="mt-3 flex min-h-8 items-center justify-between gap-2">
          {v.min_rate !== null && (
            <p className="text-sm font-semibold text-text">
              from <span className="text-2xl font-extrabold text-primary-deep">{peso(v.min_rate)}</span> / hr
            </p>
          )}
          <p className="ml-auto inline-flex items-center gap-1 text-sm">
            {rating && v.review_count ? (
              <>
                <Icon name="star" className="h-4 w-4 fill-current text-amber-400" />
                <span className="font-semibold">{rating}</span>
                <span className="sr-only"> out of 5,</span>
                <span className="text-muted">({v.review_count})</span>
              </>
            ) : (
              <span className="text-muted">
                {v.court_count ?? 0} {v.court_count === 1 ? "court" : "courts"}
              </span>
            )}
          </p>
        </div>
      </div>
    </article>
  );
}

async function FeaturedVenues() {
  // All venues, so the best-rated are picked from the whole list rather than the first few by name.
  const all = await getVenueSummaries().catch(() => null);
  if (!all) {
    return <p className="rounded-card border border-dashed border-border p-8 text-center text-muted">We couldn&apos;t load the courts. Refresh to try again.</p>;
  }
  const venues = popular(all);
  if (venues.length === 0) {
    return (
      <div className="rounded-card border border-dashed border-border p-8 text-center text-muted">
        <p>Venues appear here as court owners join.</p>
        <LinkButton href="/owner/apply" variant="secondary" className="mt-4">
          List your court
        </LinkButton>
      </div>
    );
  }
  return (
    <ul className={venues.length === 1 ? "grid max-w-lg lg:max-w-none" : GRID}>
      {venues.map((v) => (
        <li key={v.id}>
          <FeaturedCard venue={v} wide={venues.length === 1} />
        </li>
      ))}
    </ul>
  );
}

function FeaturedSkeleton() {
  return (
    <ul aria-hidden="true" className={GRID}>
      {[0, 1, 2].map((i) => (
        <li key={i} className={CARD}>
          <div className={`animate-pulse bg-border/50 ${PHOTO}`} />
          <div className="space-y-2 px-5 py-4">
            <div className="h-5 w-2/3 animate-pulse rounded bg-border/60" />
            <div className="h-4 w-1/2 animate-pulse rounded bg-border/40" />
            <div className="h-7 w-1/3 animate-pulse rounded bg-border/40" />
          </div>
        </li>
      ))}
    </ul>
  );
}

export function CourtsShowcase() {
  return (
    <section id="courts" aria-labelledby="courts-title" className="py-12 md:py-20">
      <Reveal>
      <Container className="relative z-[2] space-y-8">
        <SectionHeading
          id="courts-title"
          title={<span className="text-primary-deep">Venues in Alaminos</span>}
          action={
            <Link
              href="/venues"
              className="group inline-flex min-h-11 items-center gap-2 self-start text-sm font-semibold text-primary-deep md:self-auto"
            >
              View all venues
              <Icon name="arrowRight" className="h-4 w-4 motion-safe:transition-transform motion-safe:group-hover:translate-x-0.5" />
            </Link>
          }
        />
        <Suspense fallback={<FeaturedSkeleton />}>
          <FeaturedVenues />
        </Suspense>
        <Suspense fallback={null}>
          <MapTeaser />
        </Suspense>
      </Container>
      </Reveal>
    </section>
  );
}
