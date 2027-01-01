import type { Metadata } from "next";
import Link from "next/link";
import { notFound, unstable_rethrow } from "next/navigation";
import { Suspense } from "react";
import { CourtCalendar } from "@/components/booking/CourtCalendar";
import { Icon, type IconName } from "@/components/layout/Icon";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { LinkButton } from "@/components/ui/Button";
import { PhotoViewer } from "@/components/venues/PhotoViewer";
import { VenueMap } from "@/components/venues/VenueMap";
import { HoursTable, RateList } from "@/components/venues/CourtSchedule";
import { RatingSummary, ReviewItem, Stars } from "@/components/reviews/ReviewBits";
import { EditReview, ReviewForm } from "@/components/reviews/ReviewForms";
import { LinkPending } from "@/components/ui/LinkPending";
import { Alert } from "@/components/ui/Alert";
import { getSessionProfile } from "@/lib/auth/guards";
import { getMyReviewForVenue, getVenueRating, getVenueReviews } from "@/lib/reviews/queries";
import { createClient } from "@/lib/supabase/server";
import { groupedHours, isOpen24x7, peso } from "@/lib/schedule";
import { venuePhotoUrl } from "@/lib/storage";
import { amenityLabel, cancellationPolicyText, directionsUrl } from "@/lib/venues/constants";
import { getPublicVenue } from "@/lib/venues/queries";

export async function generateMetadata({ params }: PageProps<"/venues/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const detail = await getPublicVenue(slug);
  if (!detail) return { title: "Venue not found" };
  const { venue, photos } = detail;
  const title = venue.name;
  const description = venue.description ?? `Pickleball courts in ${venue.barangay}, Alaminos City.`;
  return {
    title,
    description,
    // The picture shown when the link is shared.
    ...(photos[0] && { openGraph: { title, description, images: [venuePhotoUrl(photos[0].path)] } }),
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

/** "₱300/hr", or "From ₱200/hr" when hours are priced differently. */
function priceText(courts: Court[]): string | null {
  const rates = courts.flatMap((c) => c.rates.map((r) => r.rate));
  if (rates.length === 0) return null;
  const low = Math.min(...rates);
  return low === Math.max(...rates) ? `${peso(low)}/hr` : `From ${peso(low)}/hr`;
}

/** What players compare on, in one line under the name. */
function venueFacts(courts: Court[]): string[] {
  if (courts.length === 0) return [];
  const indoor = courts.filter((c) => c.is_indoor).length;
  const setting = indoor === courts.length ? "Indoor" : indoor === 0 ? "Outdoor" : "Indoor and outdoor";
  const days = courts.length === 1 ? groupedHours(courts[0].hours) : [];
  const open = courts.every((c) => isOpen24x7(c.hours)) ? "Open 24/7" : days.length === 1 ? `${days[0].days} ${days[0].label}` : null;
  return [priceText(courts), setting, courts.some((c) => c.has_lights) ? "Lights" : null, open].filter((f) => f !== null);
}

function SectionTitle({ id, icon, children }: { id: string; icon: IconName; children: React.ReactNode }) {
  return (
    <h2 id={id} className="flex scroll-mt-24 items-center gap-2 text-base font-semibold">
      <Icon name={icon} className="h-5 w-5 shrink-0 text-primary" />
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
function CourtDetails({ court }: { court: Court }) {
  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-semibold">Rates and hours</h3>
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
    </Card>
  );
}

/** The review form, or a way to log in first. The venue's owner gets neither. */
async function WriteReview({ venueId, venueName, back, empty }: { venueId: string; venueName: string; back: string; empty: boolean }) {
  // Posting lands on the reviews, with the same court still chosen.
  const returnTo = `${back}#reviews-title`;
  const session = await getSessionProfile();
  if (!session) {
    return (
      <Card className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">
          {empty && "No reviews yet. "}Played at {venueName}? Log in to rate it and leave a comment.
        </p>
        <LinkButton href={`/login?next=${encodeURIComponent(back)}`} variant="secondary">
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
  const mine = await getMyReviewForVenue(venueId, session.userId).catch((e) => {
    unstable_rethrow(e);
    return undefined;
  });
  if (mine === undefined) return null;
  return (
    <Card className="space-y-3">
      <h3 className="font-semibold">{mine ? "Your review" : `Rate ${venueName}`}</h3>
      {mine?.is_hidden && <p className="text-xs text-muted">An admin hid your review, so it isn&apos;t shown here.</p>}
      {mine ? (
        <>
          <Stars rating={mine.rating} />
          {/* Keyed on the review, so the form folds away again once the change is saved. */}
          <EditReview key={`${mine.rating}:${mine.comment}`} venueId={venueId} venueName={venueName} returnTo={returnTo} existing={mine} />
        </>
      ) : (
        <ReviewForm venueId={venueId} venueName={venueName} returnTo={returnTo} />
      )}
    </Card>
  );
}

async function VenueDetail({ params, searchParams }: PageProps<"/venues/[slug]">) {
  const { slug } = await params;
  const { court: courtParam, reviewed, start, hours: hoursParam, from, shown } = await searchParams;
  // Hours picked before logging in (see CourtCalendar).
  const initialStart = typeof start === "string" && !Number.isNaN(Date.parse(start)) ? start : null;
  const initialHours = typeof hoursParam === "string" && /^([1-9]|1[0-2])$/.test(hoursParam) ? Number(hoursParam) : null;
  const detail = await getPublicVenue(slug);
  if (!detail) notFound();
  const { venue, photos, courts } = detail;
  const limit = Math.min(1000, Math.max(20, Number(shown) || 20));
  // A reviews fault must not take booking down with it.
  const feedback = await Promise.all([getVenueRating(venue.id), getVenueReviews(venue.id, limit)]).catch((e) => {
    unstable_rethrow(e);
    return null;
  });
  const [rating, reviews] = feedback ?? [{ avg: null, count: 0 }, []];
  const [cover] = photos;
  const selected = courts.find((c) => c.id === courtParam) ?? courts[0];
  const results = typeof from === "string" && from.startsWith("/search?") ? from : null;
  const keepFrom = results ? `&from=${encodeURIComponent(results)}` : "";
  const here = `/venues/${venue.slug}${selected ? `?court=${selected.id}` : ""}`;
  const facts = venueFacts(courts);
  const longAbout = (venue.description?.length ?? 0) > 120;

  return (
    <article className="space-y-3 md:space-y-6">
      <Link href={results ?? "/venues"} className="inline-flex min-h-11 items-center text-sm font-semibold text-primary hover:underline">
        {results ? "← Search results" : "← All venues"}
      </Link>
      {cover && (
        <div className="relative aspect-[4/1] overflow-hidden rounded-card bg-primary-light md:aspect-auto md:h-48">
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
            <h1 className="text-2xl font-bold break-words">{venue.name}</h1>
            {rating.count > 0 && (
              <a href="#reviews-title" className="inline-flex min-h-11 items-center hover:underline">
                <RatingSummary avg={rating.avg} count={rating.count} />
              </a>
            )}
            <p className="flex items-start gap-2 text-sm text-muted md:text-base">
              <Icon name="pin" className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
              {fullAddress(venue.address, venue.barangay)}
            </p>
            {facts.length > 0 && <p className="text-sm font-semibold md:text-base">{facts.join(" · ")}</p>}
            {venue.description && (
              <p className={longAbout ? "line-clamp-2 text-sm break-words text-muted" : "text-sm break-words whitespace-pre-line text-muted"}>
                {venue.description}
              </p>
            )}
            {longAbout && (
              <a href="#about" className="inline-flex min-h-11 items-center text-sm font-semibold text-primary underline">
                Read more
              </a>
            )}
            <div className="flex flex-wrap gap-3 pt-1">
              {venue.contact_number && (
                <LinkButton external href={`tel:${venue.contact_number}`} variant="secondary">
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
            {courts.length === 0 && (
              <div className="space-y-2">
                <p className="text-sm text-muted">No courts are taking bookings yet.</p>
                <LinkButton href="/search">Find another court</LinkButton>
              </div>
            )}
            {courts.length > 1 && (
              <ul className="flex flex-wrap gap-2">
                {courts.map((c) => (
                  <li key={c.id}>
                    <LinkButton
                      href={`/venues/${venue.slug}?court=${c.id}${keepFrom}#calendar`}
                      replace
                      variant={c.id === selected?.id ? "primary" : "secondary"}
                      aria-current={c.id === selected?.id ? "true" : undefined}
                      className="flex-col items-start gap-0 py-1.5 text-left"
                    >
                      <span className="inline-flex items-center gap-1">
                        {c.name}
                        <LinkPending />
                      </span>
                      <span className="text-xs font-medium">
                        {[priceText([c]), c.is_indoor ? "Indoor" : "Outdoor", c.has_lights ? "Lights" : null].filter(Boolean).join(" · ")}
                      </span>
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
                  returnPath={here}
                  bookableUntil={selected.bookable_until}
                  cutoffHours={venue.cancellation_cutoff_hours}
                  policyNote={venue.cancellation_policy_note}
                  contactNumber={venue.contact_number}
                  initialStart={initialStart}
                  initialHours={initialHours}
                />
              </div>
            )}
            {selected && <CourtDetails court={selected} />}
            {longAbout && (
              <p id="about" className="scroll-mt-24 break-words whitespace-pre-line text-pretty">
                {venue.description}
              </p>
            )}
          </section>

          <section aria-labelledby="reviews-title" className="space-y-4">
            <SectionTitle id="reviews-title" icon="star">
              Reviews
            </SectionTitle>
            {reviewed === "1" && <Alert tone="success">Thanks! Your review is posted.</Alert>}
            {!feedback && <p className="text-sm text-muted">Reviews couldn&apos;t load. Reload the page to try again.</p>}
            {feedback && (
              <Suspense fallback={<div className="h-24 rounded-card bg-border/40 motion-safe:animate-pulse" />}>
                <WriteReview venueId={venue.id} venueName={venue.name} back={here} empty={reviews.length === 0} />
              </Suspense>
            )}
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
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs text-muted">
                      Showing {reviews.length} of {rating.count} reviews.
                    </p>
                    {limit < 1000 && (
                      <LinkButton href={`${here}${selected ? "&" : "?"}shown=${limit + 20}${keepFrom}`} replace scroll={false} variant="secondary">
                        Show more
                        <LinkPending />
                      </LinkButton>
                    )}
                  </div>
                )}
              </Card>
            )}
          </section>
        </div>

        {/* Stays in view beside the longer column on wide screens. */}
        <aside className="flex flex-col gap-4 lg:sticky lg:top-24 lg:max-h-[calc(100dvh-7rem)] lg:self-start lg:overflow-y-auto">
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
          <Card className="space-y-2 max-lg:order-first">
            <SectionTitle id="policy-title" icon="calendar">
              Cancellation policy
            </SectionTitle>
            <p className="text-sm text-pretty text-muted">{cancellationPolicyText(venue.cancellation_cutoff_hours)}</p>
            {venue.cancellation_policy_note && (
              <p className="whitespace-pre-line text-sm text-muted">{venue.cancellation_policy_note}</p>
            )}
          </Card>
          <Card className="space-y-2 max-lg:order-first">
            <SectionTitle id="paying-title" icon="wallet">
              Paying
            </SectionTitle>
            <p className="text-sm text-pretty text-muted">
              Pay after you play: GCash (upload the receipt) or cash at the venue. You&apos;ll see the venue&apos;s payment
              details on your booking after you book.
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
      <div className="aspect-[4/1] rounded-card bg-border/50 motion-safe:animate-pulse md:aspect-auto md:h-48" />
      <div className="h-8 w-64 rounded-lg bg-border motion-safe:animate-pulse" />
      <div className="h-40 rounded-card bg-border/40 motion-safe:animate-pulse" />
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
