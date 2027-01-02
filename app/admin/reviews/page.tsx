import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/auth/RoleGate";
import { LinkTabs } from "@/components/booking/BookingBits";
import { ReviewItem } from "@/components/reviews/ReviewBits";
import { DeleteReviewButton, HideReviewButton } from "@/components/reviews/ReviewForms";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { EmptyList } from "@/components/admin/EmptyList";
import { ScrollToHash } from "@/components/ui/ScrollToHash";
import { requireRole } from "@/lib/auth/guards";
import { getAdminReviews } from "@/lib/reviews/queries";
import { formatManila } from "@/lib/time";
import { PageHeader } from "@/components/owner/PageHeader";

export const metadata: Metadata = { title: "Reviews · Admin" };

type Filter = "all" | "low" | "hidden";

async function AdminReviewsContent({ searchParams }: PageProps<"/admin/reviews">) {
  await requireRole("admin", "/admin/reviews");
  const { filter: raw, moderated } = await searchParams;
  const filter: Filter = raw === "low" || raw === "hidden" ? raw : "all";
  const reviews = await getAdminReviews(filter);
  const returnTo = filter === "all" ? "/admin/reviews" : `/admin/reviews?filter=${filter}`;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Reviews"
        description="Hidden reviews disappear from venue pages and don't count toward the rating. Deleting removes a review for good."
      />
      {moderated === "hidden" && <Alert tone="success">Review hidden.</Alert>}
      {moderated === "shown" && <Alert tone="success">Review is public again.</Alert>}
      {moderated === "deleted" && <Alert tone="success">Review deleted.</Alert>}

      <LinkTabs
        variant="underline"
        label="Filter reviews"
        items={[
          { href: "/admin/reviews", label: "All", icon: "star", active: filter === "all" },
          { href: "/admin/reviews?filter=low", label: "1–2 stars", icon: "bell", active: filter === "low" },
          { href: "/admin/reviews?filter=hidden", label: "Hidden", icon: "eyeOff", active: filter === "hidden" },
        ]}
      />

      {reviews.length >= 100 && <p className="text-sm text-muted">Showing the newest 100 reviews.</p>}

      {reviews.length === 0 ? (
        <EmptyList
          text={filter === "all" ? "No reviews yet." : filter === "low" ? "No 1–2 star reviews." : "No hidden reviews."}
          clearHref={filter === "all" ? undefined : "/admin/reviews"}
        />
      ) : (
        <ul className="space-y-3">
          <ScrollToHash />
          {reviews.map((r) => (
            <li key={r.id} id={`review-${r.id}`} className="scroll-mt-20 rounded-card target:ring-2 target:ring-primary">
              <Card className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                  <Link href={`/venues/${r.venue.slug}`} className="font-medium text-primary hover:underline">
                    {r.venue.name}
                  </Link>
                  {r.is_hidden && (
                    <Badge tone="neutral">Hidden{r.hidden_at ? ` ${formatManila(r.hidden_at, "MMM d")}` : ""}</Badge>
                  )}
                </div>
                <ReviewItem
                  venueName={r.venue.name}
                  r={{
                    id: r.id,
                    rating: r.rating,
                    comment: r.comment,
                    author: r.author?.full_name ?? "Unknown player",
                    createdAt: r.created_at,
                    ownerReply: r.owner_reply,
                    ownerRepliedAt: r.owner_replied_at,
                  }}
                />
                <div className="flex flex-wrap items-start gap-2">
                  <HideReviewButton id={r.id} hidden={r.is_hidden} returnTo={returnTo} />
                  <DeleteReviewButton id={r.id} returnTo={returnTo} />
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function AdminReviewsPage(props: PageProps<"/admin/reviews">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AdminReviewsContent {...props} />
    </Suspense>
  );
}
