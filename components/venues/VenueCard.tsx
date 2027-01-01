import Link from "next/link";
import { Icon } from "@/components/layout/Icon";
import { RatingSummary } from "@/components/reviews/ReviewBits";
import { peso } from "@/lib/schedule";
import { venuePhotoUrl } from "@/lib/storage";
import type { VenueSummary } from "@/lib/venues/queries";

export function venueTags(v: VenueSummary): string[] {
  return [
    v.has_indoor && "Indoor",
    v.has_outdoor && "Outdoor",
    v.has_lights && "Lights",
    v.has_24_7 && "Open 24/7",
  ].filter((t): t is string => !!t);
}

export function VenueCard({ venue: v, headingLevel = "h3" }: { venue: VenueSummary; headingLevel?: "h2" | "h3" }) {
  const Heading = headingLevel;
  const courts = v.court_count ?? 0;
  return (
    <article className="group relative h-full overflow-hidden rounded-card border border-border bg-surface transition-shadow motion-safe:transition-transform motion-safe:hover:-translate-y-1 hover:shadow-lg">
      <div className="relative aspect-[16/10] overflow-hidden bg-primary-light">
        {v.cover_path ? (
          <>
            {/* The whole picture shows (venues often upload logos); a blurred copy fills the frame. */}
            {/* eslint-disable-next-line @next/next/no-img-element -- static or storage-hosted venue photo */}
            <img src={venuePhotoUrl(v.cover_path)} alt="" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full scale-110 object-cover opacity-50 blur-2xl" />
            {/* eslint-disable-next-line @next/next/no-img-element -- static or storage-hosted venue photo */}
            <img
              src={venuePhotoUrl(v.cover_path)}
              alt=""
              loading="lazy"
              decoding="async"
              className="absolute inset-0 h-full w-full object-contain motion-safe:transition-transform motion-safe:duration-500 motion-safe:group-hover:scale-105"
            />
          </>
        ) : (
          <div className="absolute inset-0 flex items-center justify-center text-primary">
            <Icon name="store" className="h-10 w-10" />
          </div>
        )}
      </div>
      <div className="space-y-3 p-5">
        <div>
          <Heading className="font-bold">
            <Link href={`/venues/${v.slug}`} className="after:absolute after:inset-0">
              {v.name}
            </Link>
          </Heading>
          <p className="mt-0.5 text-sm text-muted">
            {v.barangay}, Alaminos City · {courts} {courts === 1 ? "court" : "courts"}
          </p>
        </div>
        <ul className="flex flex-wrap gap-1.5">
          {venueTags(v).map((t) => (
            <li key={t} className="rounded-full bg-primary-light px-2.5 py-0.5 text-xs font-medium text-primary">
              {t}
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap items-center justify-between gap-2">
          {v.min_rate !== null && (
            <p className="text-sm text-muted">
              <span className="text-lg font-bold text-text">{peso(v.min_rate)}</span>/hr
              {(v.max_rate ?? 0) > v.min_rate && " and up"}
            </p>
          )}
          <RatingSummary avg={v.avg_rating} count={v.review_count} compact />
        </div>
        {/* The card is one link; this says where it leads. */}
        <p aria-hidden="true" className="flex items-center gap-1 text-sm font-semibold text-primary">
          See free times
          <Icon name="chevronRight" className="h-4 w-4" />
        </p>
      </div>
    </article>
  );
}

export function VenueGridSkeleton({
  count = 3,
  className = "sm:grid-cols-2 lg:grid-cols-3",
}: {
  count?: number;
  /** Column classes for the grid. */
  className?: string;
}) {
  return (
    <ul aria-hidden="true" className={`grid gap-5 ${className}`}>
      {Array.from({ length: count }, (_, i) => (
        <li key={i} className="overflow-hidden rounded-card border border-border bg-surface">
          <div className="aspect-[16/10] animate-pulse bg-border/50" />
          <div className="space-y-2 p-5">
            <div className="h-5 w-2/3 animate-pulse rounded bg-border/60" />
            <div className="h-4 w-1/2 animate-pulse rounded bg-border/40" />
          </div>
        </li>
      ))}
    </ul>
  );
}
