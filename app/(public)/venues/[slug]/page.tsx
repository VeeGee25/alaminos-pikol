import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CourtCalendar } from "@/components/booking/CourtCalendar";
import { Icon, type IconName } from "@/components/layout/Icon";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { LinkButton } from "@/components/ui/Button";
import { PhotoViewer } from "@/components/venues/PhotoViewer";
import { VenueMap } from "@/components/venues/VenueMap";
import { HoursTable, RateList } from "@/components/venues/CourtSchedule";
import { RatingSummary, ReviewItem } from "@/components/reviews/ReviewBits";
import { ReviewForm } from "@/components/reviews/ReviewForms";
import { Alert } from "@/components/ui/Alert";
import { getSessionProfile } from "@/lib/auth/guards";
import { getMyReviewForVenue, getVenueRating, getVenueReviews } from "@/lib/reviews/queries";
import { createClient } from "@/lib/supabase/server";
import { isOpen24x7 } from "@/lib/schedule";
import { venuePhotoUrl } from "@/lib/storage";
import { amenityLabel, cancellationPolicyText, directionsUrl } from "@/lib/venues/constants";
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

type Court = NonNullable<Awaited<ReturnType<typeof getPublicVenue>>>["courts"][number];

/** "Quezon Ave, Poblacion" + barangay, without repeating the barangay or city. */
function fullAddress(address: string, barangay: string) {
  const parts = address ? [address] : [];
  if (!address.toLowerCase().includes(barangay.toLowerCase())) parts.push(barangay);
  if (!/alaminos/i.test(address)) parts.push("Alaminos City");
  return parts.join(", ");
}

function formatPhone(n: string) {
  return n.replace(/^\+63(\d{3})(\d{3})(\d{4})$/, "0$1 $2 $3");
}

function SectionTitle({ id, icon, children }: { id: string; icon: IconName; children: React.ReactNode }) {
  return (
    <h2 id={id} className="flex scroll-mt-24 items-center gap-2 text-xl font-bold">
      <Icon name={icon} className="h-6 w-6 shrink-0 text-primary" />
      {children}
    </h2>
  );
}

function CourtBadges({ court }: { court: Court }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      <Badge>{court.is_indoor ? "Indoor" : "Outdoor"}</Badge>
      {court.has_lights && <Badge>Lights</Badge>}
      {court.surface && <Badge>{court.surface}</Badge>}
      {isOpen24x7(court.hours) && <Badge tone="accent">Open 24/7</Badge>}
    </div>
  );
}

/** The shown court's surface, rates and opening hours. */
function CourtDetails({ court, slug, query }: { court: Court; slug: string; query: string }) {
  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-lg font-semibold">Rates and hours</h3>
        <CourtBadges court={court} />
      </div>
      <div className="grid gap-4 border-t border-border pt-4 sm:grid-cols-2">
        <div>
          <h4 className="mb-1 font-semibold">Rates</h4>
          <RateList rates={court.rates} />
        </div>
        <div>
          <h4 className="mb-1 font-semibold">Opening hours</h4>
          <HoursTable hours={court.hours} />
        </div>
      </div>
      <Link href={`/venues/${slug}/courts/${court.id}${query}`} className="inline-flex min-h-11 items-center text-sm font-semibold text-primary hover:underline">
        View court page →
      </Link>
    </Card>
  );
}

/** The review form, or a way to log in first. The venue's owner gets neither. */
async function WriteReview({ venueId, venueName, slug, empty }: { venueId: string; venueName: string; slug: string; empty: boolean }) {
  const returnTo = `/venues/${slug}`;
  const session = await getSessionProfile();
  if (!session) {
    return (
      <Card className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">
          {empty && "No reviews yet. "}Played at {venueName}? Log in to rate it and leave a comment.
        </p>
        <LinkButton href={`/login?next=${encodeURIComponent(returnTo)}`} variant="secondary">
          <Icon name="pencil" className="h-4 w-4" />
          Write a review
        </LinkButton>
      </Card>
    );
  }
  const supabase = await createClient();
  const { data: owned } = await supabase
    .from("venues")
    .select("id")
    .eq("id", venueId)
    .eq("owner_id", session.userId)
    .maybeSingle();
  if (owned) return empty ? <p className="text-sm text-muted">No reviews yet.</p> : null;
  const mine = await getMyReviewForVenue(venueId, session.userId);
  return (
    <Card className="space-y-3">
      <h3 className="font-semibold">{mine ? "Your review" : `Rate ${venueName}`}</h3>
      {mine?.is_hidden && <p className="text-xs text-muted">An admin hid your review, so it isn&apos;t shown here.</p>}
      <ReviewForm venueId={venueId} venueName={venueName} returnTo={returnTo} existing={mine} />
    </Card>
  );
}

async function VenueDetail({ params, searchParams }: PageProps<"/venues/[slug]">) {
  const { slug } = await params;
  const { court: courtParam, reviewed, start, hours: hoursParam } = await searchParams;
  // Hours picked before logging in (see CourtCalendar).
  const initialStart = typeof start === "string" && !Number.isNaN(Date.parse(start)) ? start : null;
  const initialHours = typeof hoursParam === "string" && /^([1-9]|1[0-2])$/.test(hoursParam) ? Number(hoursParam) : null;
  const detail = await getPublicVenue(slug);
  if (!detail) notFound();
  const { venue, photos, courts } = detail;
  const [rating, reviews] = await Promise.all([getVenueRating(venue.id), getVenueReviews(venue.id, 20)]);
  const [cover] = photos;
  const selected = courts.find((c) => c.id === courtParam) ?? courts[0];
  const picked = initialStart
    ? `?start=${encodeURIComponent(initialStart)}${initialHours ? `&hours=${initialHours}` : ""}`
    : "";

  return (
    <article className="space-y-3 md:space-y-6">
      <Link href="/venues" className="inline-flex min-h-11 items-center text-sm font-semibold text-primary hover:underline">
        ← All venues
      </Link>
      {cover && (
        <div className="relative aspect-[4/1] overflow-hidden rounded-card bg-primary-light md:aspect-[10/3]">
          {/* The whole picture always shows (venues often upload logos); a blurred copy fills the frame. */}
          {/* eslint-disable-next-line @next/next/no-img-element -- static or storage-hosted venue photo */}
          <img src={venuePhotoUrl(cover.path)} alt="" className="absolute inset-0 h-full w-full scale-110 object-cover opacity-50 blur-2xl" />
          {/* eslint-disable-next-line @next/next/no-img-element -- static or storage-hosted venue photo */}
          <img src={venuePhotoUrl(cover.path)} alt={venue.name} className="absolute inset-0 h-full w-full object-contain" fetchPriority="high" />
          <PhotoViewer venueName={venue.name} photos={photos.map((ph) => ({ id: ph.id, url: venuePhotoUrl(ph.path) }))} />
        </div>
      )}

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1.75fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-6 md:space-y-8">
          <header className="space-y-2 md:space-y-3">
            <h1 className="text-2xl font-bold md:text-5xl">{venue.name}</h1>
            {rating.count > 0 && (
              <a href="#reviews-title" className="inline-flex hover:underline">
                <RatingSummary avg={rating.avg} count={rating.count} />
              </a>
            )}
            <p className="flex items-start gap-2 text-sm text-muted md:text-base">
              <Icon name="pin" className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
              {fullAddress(venue.address, venue.barangay)}
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              {venue.contact_number && (
                <LinkButton external href={`tel:${venue.contact_number}`}>
                  <Icon name="phone" className="h-4 w-4" />
                  Call <span className="max-md:sr-only">{formatPhone(venue.contact_number)}</span>
                </LinkButton>
              )}
              {venue.lat !== null && venue.lng !== null && (
                <LinkButton external href={directionsUrl(venue.lat, venue.lng)} target="_blank" rel="noreferrer" variant="secondary">
                  <Icon name="navigate" className="h-4 w-4" />
                  Get directions
                </LinkButton>
              )}
            </div>
          </header>

          <section aria-label="Courts" className="space-y-4">
            {courts.length > 1 && (
              // On phones the court buttons speak for themselves, and the slots need the room.
              <div className="max-md:sr-only">
                <SectionTitle id="courts-title" icon="court">
                  Courts ({courts.length})
                </SectionTitle>
              </div>
            )}
            {courts.length === 0 && <p className="text-sm text-muted">No courts are taking bookings yet.</p>}
            {courts.length > 1 && (
              <ul className="flex flex-wrap gap-2">
                {courts.map((c) => (
                  <li key={c.id}>
                    <LinkButton
                      href={`/venues/${venue.slug}?court=${c.id}#calendar`}
                      replace
                      variant={c.id === selected?.id ? "primary" : "secondary"}
                      aria-current={c.id === selected?.id ? "true" : undefined}
                    >
                      {c.name}
                    </LinkButton>
                  </li>
                ))}
              </ul>
            )}
            {selected && (
              <div id="calendar" className="scroll-mt-24">
                {/* No key: the day and picked hours carry over when switching courts. */}
                <CourtCalendar
                  courtId={selected.id}
                  courtName={selected.name}
                  title={`Book ${selected.name}`}
                  venueName={venue.name}
                  returnPath={`/venues/${venue.slug}?court=${selected.id}`}
                  bookableUntil={selected.bookable_until}
                  cutoffHours={venue.cancellation_cutoff_hours}
                  policyNote={venue.cancellation_policy_note}
                  contactNumber={venue.contact_number}
                  initialStart={initialStart}
                  initialHours={initialHours}
                />
              </div>
            )}
            {selected && <CourtDetails court={selected} slug={venue.slug} query={picked} />}
            {venue.description && <p className="whitespace-pre-line text-pretty">{venue.description}</p>}
          </section>

          <section aria-labelledby="reviews-title" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <SectionTitle id="reviews-title" icon="star">
                Reviews
              </SectionTitle>
              {reviews.length > 0 && <RatingSummary avg={rating.avg} count={rating.count} />}
            </div>
            {reviewed === "1" && <Alert tone="success">Thanks! Your review is posted.</Alert>}
            <Suspense fallback={null}>
              <WriteReview venueId={venue.id} venueName={venue.name} slug={venue.slug} empty={reviews.length === 0} />
            </Suspense>
            {reviews.length > 0 && (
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
        </div>

        <aside className="space-y-4">
          {venue.lat !== null && venue.lng !== null && (
            <section aria-labelledby="location-title">
              <Card className="space-y-3">
                <SectionTitle id="location-title" icon="pin">
                  Location
                </SectionTitle>
                <VenueMap lat={venue.lat} lng={venue.lng} name={venue.name} />
              </Card>
            </section>
          )}
          {venue.amenities.length > 0 && (
            <Card className="space-y-3">
              <SectionTitle id="amenities-title" icon="layers">
                Amenities
              </SectionTitle>
              <ul className="grid grid-cols-2 gap-2 text-sm">
                {venue.amenities.map((a) => (
                  <li key={a} className="flex items-center gap-2">
                    <Icon name="check" className="h-4 w-4 shrink-0 text-primary" />
                    {amenityLabel(a)}
                  </li>
                ))}
              </ul>
            </Card>
          )}
          <Card className="space-y-2">
            <SectionTitle id="policy-title" icon="calendar">
              Cancellation policy
            </SectionTitle>
            <p className="text-sm text-pretty text-muted">{cancellationPolicyText(venue.cancellation_cutoff_hours)}</p>
            {venue.cancellation_policy_note && (
              <p className="whitespace-pre-line text-sm text-muted">{venue.cancellation_policy_note}</p>
            )}
          </Card>
          <Card className="space-y-2">
            <SectionTitle id="paying-title" icon="wallet">
              Paying
            </SectionTitle>
            <p className="text-sm text-pretty text-muted">
              Pay after you play: GCash (upload the receipt) or cash at the venue. Payment details show once you&apos;re
              signed in.
            </p>
          </Card>
        </aside>
      </div>
    </article>
  );
}

function VenueSkeleton() {
  return (
    <div role="status" className="space-y-4">
      <span className="sr-only">Loading the venue and its free times…</span>
      <div className="aspect-[4/1] animate-pulse rounded-card bg-border/50 md:aspect-[10/3]" />
      <div className="h-8 w-64 animate-pulse rounded-lg bg-border" />
      <div className="h-40 animate-pulse rounded-card bg-border/40" />
    </div>
  );
}

export default function VenuePage(props: PageProps<"/venues/[slug]">) {
  return (
    <Suspense fallback={<VenueSkeleton />}>
      <VenueDetail {...props} />
    </Suspense>
  );
}
