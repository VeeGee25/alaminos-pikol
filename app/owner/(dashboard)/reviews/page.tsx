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
import { requireRole } from "@/lib/auth/guards";
import { bookingTimeLabel } from "@/lib/bookings/status";
import { countUnreplied, getOwnerReviews, getVenueRating, type OwnerReviewTab } from "@/lib/reviews/queries";
import { getOwnerVenues } from "@/lib/venues/queries";
import { PageHeader } from "@/components/owner/PageHeader";
import { Icon } from "@/components/layout/Icon";

export const metadata: Metadata = { title: "Reviews" };

async function ReviewsContent({ searchParams }: PageProps<"/owner/reviews">) {
  const { userId } = await requireRole("owner", "/owner/reviews");
  const { tab: rawTab, replied } = await searchParams;
  const tab: OwnerReviewTab = rawTab === "all" ? "all" : "needs_reply";
  const [reviews, needsReply, venues] = await Promise.all([
    getOwnerReviews(userId, tab),
    countUnreplied(userId),
    getOwnerVenues(userId),
  ]);
  const ratings = new Map(await Promise.all(venues.map(async (v) => [v.id, await getVenueRating(v.id)] as const)));
  // An empty "needs reply" list only means "all done" if there was something to reply to.
  const anyReviews = reviews.length > 0 || (tab === "needs_reply" && (await getOwnerReviews(userId, "all", 1)).length > 0);
  const returnTo = tab === "all" ? "/owner/reviews?tab=all" : "/owner/reviews";

  return (
    <div className="space-y-5">
      <PageHeader
        title="Reviews"
        description="Ratings from players and visitors. Your reply is public, under their review."
      />
      {replied === "1" && <Alert tone="success">Reply posted. It&apos;s now public on your venue page.</Alert>}

      {venues.length > 0 && (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {venues.map((v) => {
            const r = ratings.get(v.id);
            return (
              <li key={v.id} className="flex items-center gap-3 rounded-card border border-border bg-surface p-4 shadow-sm">
                <Icon name="star" className="h-6 w-6 shrink-0 text-primary" />
                <div className="min-w-0">
                <p className="truncate font-semibold">{v.name}</p>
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

      {reviews.length === 0 ? (
        <Card className="text-center text-sm text-muted">
          {tab === "needs_reply" && anyReviews ? "You've replied to every review. Nice!" : "No reviews yet. They show up here as people rate your venue."}
        </Card>
      ) : (
        <ul className="space-y-3">
          {reviews.map((r) => (
            <li key={r.id}>
              <Card className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                  <span>
                    {r.venue.name}
                    {r.booking && (
                      <>
                        {" · "}
                        <Link href={`/owner/bookings/${r.booking.id}`} className="font-medium text-primary hover:underline">
                          {r.booking.court.name}, {bookingTimeLabel(r.booking.starts_at, r.booking.ends_at)}
                        </Link>
                      </>
                    )}
                  </span>
                  {r.is_hidden && <Badge tone="neutral">Hidden by an admin</Badge>}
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
                {!r.is_hidden && <ReplyForm id={r.id} existing={r.owner_reply} returnTo={returnTo} />}
              </Card>
            </li>
          ))}
        </ul>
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
