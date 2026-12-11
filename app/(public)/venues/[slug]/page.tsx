import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Icon } from "@/components/layout/Icon";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { buttonClasses } from "@/components/ui/Button";
import { HoursTable, RateList } from "@/components/venues/CourtSchedule";
import { VenueMap } from "@/components/venues/VenueMap";
import { RatingSummary, ReviewItem } from "@/components/reviews/ReviewBits";
import { getVenueRating, getVenueReviews } from "@/lib/reviews/queries";
import { isOpen24x7 } from "@/lib/schedule";
import { venuePhotoUrl } from "@/lib/storage";
import { amenityLabel, cutoffLabel } from "@/lib/venues/constants";
import { getPublicVenue } from "@/lib/venues/queries";

export async function generateMetadata({ params }: PageProps<"/venues/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const detail = await getPublicVenue(slug);
  if (!detail) return { title: "Venue not found" };
  const { venue } = detail;
  return {
    title: venue.name,
    description: venue.description ?? `Pickleball courts in ${venue.barangay}, Alaminos City.`,
  };
}

/** "Quezon Ave, Poblacion" + barangay, without repeating the barangay or city. */
function fullAddress(address: string, barangay: string) {
  const parts = [address];
  if (!address.toLowerCase().includes(barangay.toLowerCase())) parts.push(barangay);
  if (!/alaminos/i.test(address)) parts.push("Alaminos City");
  return parts.join(", ");
}

function formatPhone(n: string) {
  return n.replace(/^\+63(\d{3})(\d{3})(\d{4})$/, "0$1 $2 $3");
}

async function VenueDetail({ params }: { params: PageProps<"/venues/[slug]">["params"] }) {
  const { slug } = await params;
  const detail = await getPublicVenue(slug);
  if (!detail) notFound();
  const { venue, photos, courts } = detail;
  const [rating, reviews] = await Promise.all([getVenueRating(venue.id), getVenueReviews(venue.id, 20)]);
  const [cover, ...rest] = photos;

  return (
    <article className="space-y-8">
      <div className="space-y-4">
        <Link href="/venues" className="text-sm font-medium text-primary hover:underline">
          ← All venues
        </Link>
        {cover && (
          <div className={`grid gap-2 ${rest.length > 0 ? "md:grid-cols-3 md:grid-rows-2" : ""}`}>
            <div className={`relative aspect-[16/9] overflow-hidden rounded-card bg-primary-light ${rest.length > 0 ? "md:col-span-2 md:row-span-2 md:aspect-auto md:min-h-80" : "md:aspect-[3/1]"}`}>
              {/* eslint-disable-next-line @next/next/no-img-element -- static or storage-hosted venue photo */}
              <img src={venuePhotoUrl(cover.path)} alt={`${venue.name}`} className="absolute inset-0 h-full w-full object-cover" fetchPriority="high" />
            </div>
            {rest.slice(0, 2).map((p, i) => (
              <div key={p.id} className={`relative hidden overflow-hidden rounded-card bg-primary-light md:block ${rest.length === 1 ? "md:row-span-2" : "aspect-[16/10]"}`}>
                {/* eslint-disable-next-line @next/next/no-img-element -- static or storage-hosted venue photo */}
                <img src={venuePhotoUrl(p.path)} alt={`${venue.name} photo ${i + 2}`} loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
              </div>
            ))}
          </div>
        )}
        <div className="space-y-2">
          <h1 className="text-3xl font-bold">{venue.name}</h1>
          {rating.count > 0 && (
            <a href="#reviews-title" className="inline-flex hover:underline">
              <RatingSummary avg={rating.avg} count={rating.count} />
            </a>
          )}
          <p className="flex items-start gap-1.5 text-muted">
            <Icon name="pin" className="mt-0.5 h-4 w-4 shrink-0" />
            {fullAddress(venue.address, venue.barangay)}
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            {venue.contact_number && (
              <a href={`tel:${venue.contact_number}`} className={buttonClasses({ variant: "secondary" })}>
                Call {formatPhone(venue.contact_number)}
              </a>
            )}
            {venue.lat !== null && venue.lng !== null && (
              <a
                href={`https://www.google.com/maps/dir/?api=1&destination=${venue.lat},${venue.lng}`}
                target="_blank"
                rel="noreferrer"
                className={buttonClasses({ variant: "secondary" })}
              >
                Get directions ↗
              </a>
            )}
          </div>
        </div>
        {venue.description && <p className="max-w-3xl whitespace-pre-line">{venue.description}</p>}
      </div>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <section aria-labelledby="courts-title" className="space-y-4">
          <h2 id="courts-title" className="text-xl font-bold">
            Courts ({courts.length})
          </h2>
          {courts.length === 0 && <p className="text-muted">No courts are open for booking right now.</p>}
          <ul className="space-y-4">
            {courts.map((c) => (
              <li key={c.id}>
                <Card className="space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1.5">
                      <h3 className="text-lg font-semibold">{c.name}</h3>
                      <div className="flex flex-wrap gap-1.5">
                        <Badge>{c.is_indoor ? "Indoor" : "Outdoor"}</Badge>
                        {c.has_lights && <Badge>Lights</Badge>}
                        {c.surface && <Badge>{c.surface}</Badge>}
                        {isOpen24x7(c.hours) && <Badge tone="accent">Open 24/7</Badge>}
                      </div>
                    </div>
                    <Link href={`/venues/${venue.slug}/courts/${c.id}`} className={buttonClasses()}>
                      View court
                    </Link>
                  </div>
                  <div className="grid gap-5 sm:grid-cols-2">
                    <div>
                      <h4 className="mb-2 text-sm font-semibold">Rates</h4>
                      <RateList rates={c.rates} />
                    </div>
                    <div>
                      <h4 className="mb-2 text-sm font-semibold">Hours</h4>
                      <HoursTable hours={c.hours} />
                    </div>
                  </div>
                </Card>
              </li>
            ))}
          </ul>

          <section aria-labelledby="reviews-title" className="space-y-4 pt-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="reviews-title" className="scroll-mt-24 text-xl font-bold">
                Reviews
              </h2>
              <RatingSummary avg={rating.avg} count={rating.count} />
            </div>
            {reviews.length === 0 ? (
              <p className="text-sm text-muted">
                No reviews yet. Players can rate {venue.name} after they play here.
              </p>
            ) : (
              <Card>
                <ul className="divide-y divide-border">
                  {reviews.map((r) => (
                    <li key={r.id} className="py-4 first:pt-0 last:pb-0">
                      <ReviewItem
                        venueName={venue.name}
                        r={{
                          id: r.id,
                          rating: r.rating,
                          comment: r.comment,
                          author: r.author_first_name,
                          courtName: r.court_name,
                          createdAt: r.created_at,
                          ownerReply: r.owner_reply,
                          ownerRepliedAt: r.owner_replied_at,
                        }}
                      />
                    </li>
                  ))}
                </ul>
                {rating.count > reviews.length && (
                  <p className="mt-4 text-xs text-muted">Showing the {reviews.length} most recent of {rating.count} reviews.</p>
                )}
              </Card>
            )}
          </section>
        </section>

        <aside className="space-y-4">
          {venue.lat !== null && venue.lng !== null && (
            <section aria-labelledby="location-title" className="space-y-2">
              <h2 id="location-title" className="text-lg font-semibold">
                Location
              </h2>
              <VenueMap lat={venue.lat} lng={venue.lng} name={venue.name} />
            </section>
          )}
          {venue.amenities.length > 0 && (
            <Card>
              <h2 className="mb-2 text-lg font-semibold">Amenities</h2>
              <ul className="grid grid-cols-2 gap-1.5 text-sm">
                {venue.amenities.map((a) => (
                  <li key={a} className="flex items-center gap-1.5">
                    <Icon name="check" className="h-4 w-4 text-primary" />
                    {amenityLabel(a)}
                  </li>
                ))}
              </ul>
            </Card>
          )}
          <Card>
            <h2 className="mb-2 text-lg font-semibold">Cancellation policy</h2>
            <p className="text-sm">{cutoffLabel(venue.cancellation_cutoff_hours)} the booking starts.</p>
            {venue.cancellation_policy_note && (
              <p className="mt-2 whitespace-pre-line text-sm text-muted">{venue.cancellation_policy_note}</p>
            )}
          </Card>
          <Card className="bg-primary-light/50">
            <h2 className="mb-1 text-lg font-semibold">Paying</h2>
            <p className="text-sm text-muted">
              Pay the venue by GCash after you request a booking, then upload your receipt. Payment details show once
              you&apos;re signed in.
            </p>
          </Card>
        </aside>
      </div>
    </article>
  );
}

function VenueSkeleton() {
  return (
    <div aria-hidden="true" className="space-y-4">
      <div className="aspect-[16/9] animate-pulse rounded-card bg-border/50 md:aspect-[3/1]" />
      <div className="h-8 w-64 animate-pulse rounded-lg bg-border" />
      <div className="h-40 animate-pulse rounded-card bg-border/40" />
    </div>
  );
}

export default function VenuePage({ params }: PageProps<"/venues/[slug]">) {
  return (
    <Suspense fallback={<VenueSkeleton />}>
      <VenueDetail params={params} />
    </Suspense>
  );
}
