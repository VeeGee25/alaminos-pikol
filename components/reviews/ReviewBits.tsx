import { Icon } from "@/components/layout/Icon";
import { cn } from "@/lib/cn";
import { formatRating, reviewCountLabel } from "@/lib/reviews/display";
import { formatManila } from "@/lib/time";

/** Five stars, filled up to `rating`, with a text label for screen readers. */
export function Stars({ rating, className }: { rating: number; className?: string }) {
  const r = Math.round(rating);
  return (
    <span role="img" aria-label={`${r} out of 5 stars`} className={cn("inline-flex items-center gap-0.5", className)}>
      {[1, 2, 3, 4, 5].map((n) => (
        <span key={n} aria-hidden="true" className={n <= r ? "text-pending" : "text-muted"}>
          {n <= r ? "★" : "☆"}
        </span>
      ))}
    </span>
  );
}

/** "★ 4.3 · 12 reviews" (or "No reviews yet"). */
export function RatingSummary({
  avg,
  count,
  className,
  compact = false,
}: {
  avg: number | null | undefined;
  count: number | null | undefined;
  className?: string;
  compact?: boolean;
}) {
  const value = formatRating(avg);
  if (!value || !count) {
    return compact ? null : <span className={cn("text-sm text-muted", className)}>No reviews yet</span>;
  }
  return (
    <span className={cn("inline-flex items-center gap-1 text-sm", className)}>
      <Icon name="star" className="h-4 w-4 fill-current text-pending" />
      <span className="font-semibold text-text">{value}</span>
      <span className="sr-only"> out of 5,</span>
      <span className="text-muted">
        {compact ? `(${count})` : `· ${reviewCountLabel(count)}`}
      </span>
    </span>
  );
}

export interface ReviewItemData {
  id: string;
  rating: number;
  comment: string | null;
  author: string;
  courtName?: string | null;
  createdAt: string;
  ownerReply: string | null;
  ownerRepliedAt: string | null;
}

/** One review with the owner's reply underneath. */
export function ReviewItem({ r, venueName, children }: { r: ReviewItemData; venueName: string; children?: React.ReactNode }) {
  return (
    <article id={`review-${r.id}`} className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Stars rating={r.rating} />
          <span className="min-w-0 break-words text-sm font-semibold">{r.author}</span>
        </div>
        <p className="text-xs text-muted">
          {r.courtName ? `${r.courtName} · ` : ""}
          <span className="whitespace-nowrap">{formatManila(r.createdAt, "MMM d, yyyy")}</span>
        </p>
      </div>
      {r.comment && <p className="max-w-prose whitespace-pre-line text-pretty break-words text-sm">{r.comment}</p>}
      {r.ownerReply && (
        <div className="ml-3 border-l-2 border-primary/30 pl-3 text-sm">
          <p className="text-xs font-semibold text-muted">
            Reply from {venueName}
            {r.ownerRepliedAt && ` · ${formatManila(r.ownerRepliedAt, "MMM d, yyyy")}`}
          </p>
          <p className="mt-0.5 max-w-prose whitespace-pre-line text-pretty break-words">{r.ownerReply}</p>
        </div>
      )}
      {children}
    </article>
  );
}
