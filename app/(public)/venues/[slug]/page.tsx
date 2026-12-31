import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CourtCalendar } from "@/components/booking/CourtCalendar";
import { Icon, type IconName } from "@/components/layout/Icon";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { LinkButton } from "@/components/ui/Button";
import { cn } from "@/lib/cn";
import { PhotoViewer } from "@/components/venues/PhotoViewer";
import { VenueMap } from "@/components/venues/VenueMap";
import { RatingSummary, ReviewItem } from "@/components/reviews/ReviewBits";
import { ReviewForm } from "@/components/reviews/ReviewForms";
import { Alert } from "@/components/ui/Alert";
import { getSessionProfile } from "@/lib/auth/guards";
import { getMyReviewForVenue, getVenueRating, getVenueReviews } from "@/lib/reviews/queries";
import { createClient } from "@/lib/supabase/server";
import { groupedHours, isOpen24x7, rateLegend } from "@/lib/schedule";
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

/** A court in the list. Tapping it shows its calendar below. */
function CourtCard({ court, slug, selected }: { court: Court; slug: string; selected: boolean }) {
  const rates = rateLegend(court.rates);
  return (
    <Card className={cn("relative space-y-4 transition-shadow hover:shadow-md", selected && "border-primary ring-1 ring-primary")}>
      <div className="flex flex-wrap items-center gap-4">
        <span aria-hidden="true" className="flex h-16 w-20 shrink-0 items-center justify-center rounded-xl bg-primary-light text-primary">
          <Icon name="court" className="h-12 w-12" />
        </span>
        <div className="min-w-0 flex-1 space-y-1.5">
          <h3 className="text-xl font-bold">
            {/* The link's ::after covers the card, so the whole card selects the court. */}
            <Link
              href={`/venues/${slug}?court=${court.id}#calendar`}
              replace
              aria-current={selected ? "true" : undefined}
              className="after:absolute after:inset-0 after:rounded-card"
            >
              {court.name}
            </Link>
          </h3>
          <div className="flex flex-wrap gap-1.5">
            <Badge>{court.is_indoor ? "Indoor" : "Outdoor"}</Badge>
            {court.has_lights && <Badge>Lights</Badge>}
            {court.surface && <Badge>{court.surface}</Badge>}
            {isOpen24x7(court.hours) && <Badge tone="accent">Open 24/7</Badge>}
          </div>
        </div>
        <LinkButton href={`/venues/${slug}/courts/${court.id}`} className="relative">
          <Icon name="arrowRight" className="h-4 w-4" />
          View court
        </LinkButton>
      </div>

      <div className="grid gap-4 border-t border-border pt-4 sm:grid-cols-2 sm:divide-x sm:divide-border">
        <div className="flex gap-3 sm:pr-4">
          <Icon name="layers" className="mt-0.5 h-6 w-6 shrink-0 text-primary" />
          <div className="min-w-0 flex-1">
            <h4 className="font-semibold">Rate</h4>
            {rates.length === 0 && <p className="text-sm text-muted">Rates not set.</p>}
            <ul className="space-y-1">
              {rates.map((l, i) => (
                <li key={i} className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
                  <span className="text-muted">
                    {l.days} · {l.range}
                    {l.label && ` (${l.label})`}
                  </span>
                  <span className="text-base font-semibold">{l.rate}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
        <div className="flex gap-3 sm:pl-4">
          <Icon name="clock" className="mt-0.5 h-6 w-6 shrink-0 text-primary" />
          <div>
            <h4 className="font-semibold">Hours</h4>
            <dl className="space-y-1 text-sm text-muted">
              {groupedHours(court.hours).map((d) => (
                <div key={d.days}>
                  <dt>{d.days}</dt>
                  <dd>{d.label}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </div>
    </Card>
  );
}

/** The review form, or a way to log in first. The venue's owner gets neither. */
async function WriteReview({ venueId, venueName, slug }: { venueId: string; venueName: string; slug: string }) {
  const returnTo = `/venues/${slug}`;
  const session = await getSessionProfile();
  if (!session) {
    return (
      <Card className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">Played at {venueName}? Log in to rate it and leave a comment.</p>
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
  if (owned) return null;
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

  return (
    <article className="space-y-6">
      <Link href="/venues" className="inline-block text-sm font-semibold text-primary hover:underline">
        ← All venues
      </Link>
      {cover && (
        <div className="relative aspect-[16/9] overflow-hidden rounded-card bg-primary-light md:aspect-[10/3]">
          {/* eslint-disable-next-line @next/next/no-img-element -- static or storage-hosted venue photo */}
          <img src={venuePhotoUrl(cover.path)} alt={venue.name} className="absolute inset-0 h-full w-full object-cover" fetchPriority="high" />
          <PhotoViewer venueName={venue.name} photos={photos.map((ph) => ({ id: ph.id, url: venuePhotoUrl(ph.path) }))} />
        </div>
      )}

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1.75fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-8">
          <header className="space-y-3">
            <h1 className="text-4xl font-bold md:text-5xl">{venue.name}</h1>
            {rating.count > 0 && (
              <a href="#reviews-title" className="inline-flex hover:underline">
                <RatingSummary avg={rating.avg} count={rating.count} />
              </a>
            )}
            <p className="flex items-start gap-2 text-muted">
              <Icon name="pin" className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
              {fullAddress(venue.address, venue.barangay)}
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              {venue.contact_number && (
                <LinkButton external href={`tel:${venue.contact_number}`}>
                  <Icon name="phone" className="h-4 w-4" />
                  Call {formatPhone(venue.contact_number)}
                </LinkButton>
              )}
              {venue.lat !== null && venue.lng !== null && (
                <LinkButton external href={directionsUrl(venue.lat, venue.lng)} target="_blank" rel="noreferrer" variant="secondary">
                  <Icon name="navigate" className="h-4 w-4" />
                  Get directions
                </LinkButton>
              )}
            </div>
            {venue.description && <p className="whitespace-pre-line">{venue.description}</p>}
          </header>

          <section aria-labelledby="courts-title" className="space-y-4">
            <SectionTitle id="courts-title" icon="court">
              Courts ({courts.length})
            </SectionTitle>
            {courts.length === 0 && <p className="text-sm text-muted">No courts are taking bookings yet.</p>}
            {courts.length > 1 && <p className="text-sm text-muted">Tap a court to see its calendar.</p>}
            <ul className="space-y-4">
              {courts.map((c) => (
                <li key={c.id}>
                  <CourtCard court={c} slug={venue.slug} selected={courts.length > 1 && c.id === selected?.id} />
                </li>
              ))}
            </ul>
          </section>

          {selected && (
            <div id="calendar" className="scroll-mt-24">
              <Card>
                {/* The key starts a fresh week and selection for each court. */}
                <CourtCalendar
                  key={selected.id}
                  courtId={selected.id}
                  courtName={selected.name}
                  venueName={venue.name}
                  returnPath={`/venues/${venue.slug}?court=${selected.id}`}
                  bookableUntil={selected.bookable_until}
                  cutoffHours={venue.cancellation_cutoff_hours}
                  policyNote={venue.cancellation_policy_note}
                  rateLines={rateLegend(selected.rates)}
                  initialStart={initialStart}
                  initialHours={initialHours}
                />
              </Card>
            </div>
          )}

          <section aria-labelledby="reviews-title" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <SectionTitle id="reviews-title" icon="star">
                Reviews
              </SectionTitle>
              {reviews.length > 0 && <RatingSummary avg={rating.avg} count={rating.count} />}
            </div>
            {reviewed === "1" && <Alert tone="success">Thanks! Your review is posted.</Alert>}
            <Suspense fallback={null}>
              <WriteReview venueId={venue.id} venueName={venue.name} slug={venue.slug} />
            </Suspense>
            {reviews.length === 0 ? (
              <div className="flex flex-col items-center gap-2 rounded-card bg-primary-light/50 px-5 py-8 text-center">
                <Icon name="chat" className="h-12 w-12 text-muted" />
                <p className="text-lg font-semibold">No reviews yet</p>
                <p className="text-muted">Be the first to share your experience at {venue.name}.</p>
              </div>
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
            <p className="text-sm text-muted">{cancellationPolicyText(venue.cancellation_cutoff_hours)}</p>
            {venue.cancellation_policy_note && (
              <p className="whitespace-pre-line text-sm text-muted">{venue.cancellation_policy_note}</p>
            )}
          </Card>
          <Card className="space-y-2">
            <SectionTitle id="paying-title" icon="wallet">
              Paying
            </SectionTitle>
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

export default function VenuePage(props: PageProps<"/venues/[slug]">) {
  return (
    <Suspense fallback={<VenueSkeleton />}>
      <VenueDetail {...props} />
    </Suspense>
  );
}
