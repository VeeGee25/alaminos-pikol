import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/auth/RoleGate";
import { LinkTabs } from "@/components/booking/BookingBits";
import { RatingSummary, ReviewItem } from "@/components/reviews/ReviewBits";
import { ReplyForm } from "@/components/reviews/ReviewForms";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { Button, LinkButton } from "@/components/ui/Button";
import { Select } from "@/components/ui/Select";
import { DropQueryParams } from "@/components/ui/DropQueryParams";
import { ReportProblemButton } from "@/components/reports/ReportProblemButton";
import { UnsavedGuard } from "@/components/owner/UnsavedGuard";
import { requireRole } from "@/lib/auth/guards";
import { bookingTimeLabel } from "@/lib/bookings/status";
import { countUnreplied, getOwnerReviews, getVenueRating, type OwnerReviewTab } from "@/lib/reviews/queries";
import { getOwnerVenues } from "@/lib/venues/queries";
import { PageHeader } from "@/components/owner/PageHeader";
import { Icon } from "@/components/layout/Icon";

export const metadata: Metadata = { title: "Reviews" };

const LIMIT = 100;

async function ReviewsContent({ searchParams }: PageProps<"/owner/reviews">) {
  const { userId } = await requireRole("owner", "/owner/reviews");
  const { tab: rawTab, replied, removed, venue, rating } = await searchParams;
  const tab: OwnerReviewTab = rawTab === "all" ? "all" : "needs_reply";
  const [needsReply, venues] = await Promise.all([countUnreplied(userId), getOwnerVenues(userId)]);
  // Filters belong to "All reviews"; anything unrecognised is ignored.
  const venueId = tab === "all" ? venues.find((v) => v.id === venue)?.id : undefined;
  const stars = tab === "all" && ["1", "2", "3", "4", "5"].includes(String(rating)) ? Number(rating) : undefined;
  const filtered = Boolean(venueId || stars);
  const reviews = await getOwnerReviews(userId, tab, LIMIT, { venueId, rating: stars });
  const ratings = new Map(await Promise.all(venues.map(async (v) => [v.id, await getVenueRating(v.id)] as const)));
  // An empty "needs reply" list only means "all done" if there was something to reply to.
  const anyReviews = reviews.length > 0 || (tab === "needs_reply" && (await getOwnerReviews(userId, "all", 1)).length > 0);
  const query = new URLSearchParams(
    tab === "all" ? { tab: "all", ...(venueId && { venue: venueId }), ...(stars && { rating: String(stars) }) } : {},
  ).toString();
  const returnTo = query ? `/owner/reviews?${query}` : "/owner/reviews";
  const listed = venues.some((v) => v.is_published && !v.is_suspended);

  return (
    <div className="space-y-5">
      <UnsavedGuard />
      <DropQueryParams names={["replied", "removed"]} />
      <PageHeader
        title="Reviews"
        description="Ratings from players and visitors. Your reply is public, under their review."
      />
      {replied === "1" && (
        <Alert tone="success">
          Reply posted. It&apos;s now public on your venue page.
          {tab === "needs_reply" && (
            <>
              {" "}
              <Link href="/owner/reviews?tab=all" className="font-semibold underline">
                See it in All reviews
              </Link>
            </>
          )}
        </Alert>
      )}
      {removed === "1" && <Alert tone="success">Reply deleted. It no longer shows on your venue page.</Alert>}

      {venues.length > 0 && (
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {venues.map((v) => {
            const r = ratings.get(v.id);
            return (
              <li key={v.id} className="flex min-w-0 items-center gap-3 rounded-card border border-border bg-surface p-4 shadow-sm">
                <Icon name="star" className="h-6 w-6 shrink-0 text-primary" />
                <div className="min-w-0 flex-1">
                <p className="line-clamp-2 break-words font-semibold">{v.name}</p>
                <RatingSummary avg={r?.avg} count={r?.count} className="mt-1" />
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <LinkTabs variant="underline"
        label="Reviews"
        items={[
          { href: "/owner/reviews", label: `Needs reply (${needsReply})`, active: tab === "needs_reply" },
          { href: "/owner/reviews?tab=all", label: "All reviews", active: tab === "all" },
        ]}
      />

      {tab === "all" && (filtered || reviews.length > 0) && (
        <form action="/owner/reviews" className="flex flex-wrap items-end gap-2">
          <input type="hidden" name="tab" value="all" />
          {venues.length > 1 && (
            <label className="min-w-0 grow text-sm font-medium sm:grow-0 sm:basis-64">
              Venue
              <Select key={venueId ?? ""} name="venue" defaultValue={venueId ?? ""}>
                <option value="">All venues</option>
                {venues.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </Select>
            </label>
          )}
          <label className="grow text-sm font-medium sm:grow-0 sm:basis-40">
            Rating
            <Select key={stars ?? ""} name="rating" defaultValue={stars ?? ""}>
              <option value="">All ratings</option>
              {[5, 4, 3, 2, 1].map((n) => (
                <option key={n} value={n}>
                  {n === 1 ? "1 star" : `${n} stars`}
                </option>
              ))}
            </Select>
          </label>
          <Button type="submit" variant="secondary">
            Filter
          </Button>
        </form>
      )}

      {reviews.length === 0 ? (
        <Card className="space-y-3 text-center text-sm text-muted">
          <p className="text-balance">
            {filtered
              ? "No reviews match this filter."
              : tab === "needs_reply" && anyReviews
                ? "You've replied to every review. Nice!"
                : listed
                  ? "No reviews yet. They show up here as people rate your venue."
                  : "No reviews yet. People can rate a venue once it is published."}
          </p>
          {!filtered && !listed && (
            <LinkButton href="/owner/venues" variant="secondary">
              {venues.length === 0 ? "Add a venue" : "Finish setting up"}
            </LinkButton>
          )}
        </Card>
      ) : (
        <ul className="space-y-3">
          {reviews.map((r) => (
            <li key={r.id}>
              <Card className="space-y-3">
                <div className="text-xs text-muted">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="min-w-0 break-words">{r.venue.name}</span>
                    {r.is_hidden && <Badge tone="neutral">Hidden by an admin: not public or counted</Badge>}
                  </div>
                  {r.booking && (
                    <Link
                      href={`/owner/bookings/${r.booking.id}`}
                      className="flex min-h-11 w-fit flex-wrap items-center gap-x-1 font-medium text-primary hover:underline"
                    >
                      <span>{r.booking.court.name},</span>
                      <span>{bookingTimeLabel(r.booking.starts_at, r.booking.ends_at)}</span>
                    </Link>
                  )}
                </div>
                <ReviewItem
                  venueName={r.venue.name}
                  r={{
                    id: r.id,
                    rating: r.rating,
                    comment: r.comment,
                    author: r.author?.full_name ?? "A player",
                    createdAt: r.created_at,
                    ownerReply: r.owner_reply,
                    ownerRepliedAt: r.owner_replied_at,
                  }}
                />
                {!r.is_hidden && (
                  // A new reply time remounts the form, which closes it.
                  <ReplyForm
                    key={r.owner_replied_at ?? "none"}
                    id={r.id}
                    author={r.author?.full_name ?? "a player"}
                    existing={r.owner_reply}
                    returnTo={returnTo}
                  />
                )}
                <ReportProblemButton
                  className="-my-2 inline-flex min-h-11 items-center text-xs font-medium text-muted underline-offset-2 hover:underline"
                  message={`Reporting a review of ${r.venue.name} by ${r.author?.full_name ?? "a player"} (review ${r.id}). What is wrong with it: `}
                >
                  Report to admin
                </ReportProblemButton>
              </Card>
            </li>
          ))}
        </ul>
      )}
      {reviews.length === LIMIT && (
        <p className="text-center text-xs text-muted">
          Showing the latest {LIMIT}. Filter by venue or rating to find older ones.
        </p>
      )}
    </div>
  );
}

export default function OwnerReviewsPage(props: PageProps<"/owner/reviews">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ReviewsContent {...props} />
    </Suspense>
  );
}
