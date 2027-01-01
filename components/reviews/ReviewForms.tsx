"use client";

import { useActionState, useState } from "react";
import type { FormState } from "@/lib/auth/actions";
import { DeleteButton } from "@/components/ui/DeleteButton";
import { deleteReview } from "@/lib/admin/actions";
import { replyToReview, setReviewHidden, submitReview } from "@/lib/reviews/actions";
import { MAX_REPLY, MAX_REVIEW_COMMENT, RATING_WORDS } from "@/lib/reviews/display";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/Button";
import { FormError } from "@/components/ui/FormError";
import { FormMessages } from "@/components/ui/FormMessages";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { TextareaField } from "@/components/ui/Textarea";
import { reviewSchema, replySchema } from "@/lib/validators/forms";
import { useLiveErrors } from "@/lib/hooks/useLiveErrors";
import { keepInput, reachServer } from "@/lib/reach-server";

/** 1–5 stars as a radio group (keyboard: arrow keys move between stars). */
function StarPicker({ value, onChange, error }: { value: number; onChange: (n: number) => void; error?: string }) {
  return (
    <fieldset aria-describedby={error ? "rating-error" : undefined}>
      <legend className="mb-1 text-sm font-medium">Your rating</legend>
      <div className="flex items-center gap-1">
        {[1, 2, 3, 4, 5].map((n) => (
          <label key={n} className="cursor-pointer">
            <input
              type="radio"
              name="rating"
              value={n}
              checked={value === n}
              onChange={() => onChange(n)}
              className="peer sr-only"
              aria-label={`${n} ${n === 1 ? "star" : "stars"}, ${RATING_WORDS[n]}`}
            />
            <span
              aria-hidden="true"
              className={cn(
                "flex h-11 w-11 items-center justify-center rounded-lg text-3xl leading-none transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-primary",
                n <= value ? "text-pending" : "text-muted hover:text-pending",
              )}
            >
              {n <= value ? "★" : "☆"}
            </span>
          </label>
        ))}
        <span className="ml-2 text-sm text-muted" aria-live="polite">
          {value ? RATING_WORDS[value] : "Tap a star"}
        </span>
      </div>
      <FormError id="rating-error" message={error} />
    </fieldset>
  );
}

/** Rate a venue, or edit the rating you gave it. */
export function ReviewForm({
  venueId,
  venueName,
  returnTo,
  existing,
}: {
  venueId: string;
  venueName: string;
  returnTo: string;
  existing?: { rating: number; comment: string | null } | null;
}) {
  const [result, action] = useActionState<FormState, FormData>(
    (prev, fd) => reachServer(() => submitReview(prev, fd), prev),
    {},
  );
  const [state, check] = useLiveErrors(reviewSchema, result);
  const [rating, setRating] = useState(() => Number(state.values?.rating) || existing?.rating || 0);
  return (
    <form onChange={check} onReset={keepInput} action={action} className="space-y-4" noValidate>
      <FormMessages state={state} />
      <input type="hidden" name="venue_id" value={venueId} />
      <input type="hidden" name="return_to" value={returnTo} />
      <StarPicker value={rating} onChange={setRating} error={state.fieldErrors?.rating?.[0]} />
      <TextareaField
        id="review-comment"
        name="comment"
        label="Comment (optional)"
        rows={3}
        maxLength={MAX_REVIEW_COMMENT}
        placeholder={`How was ${venueName}? Court surface, lights, staff, parking…`}
        defaultValue={state.values?.comment ?? existing?.comment ?? ""}
        errors={state.fieldErrors?.comment}
      />
      <p className="text-xs text-muted">
        Your review is public with your first name. One review per venue; posting again replaces it.
      </p>
      <SubmitButton disabled={!rating} pendingText="Posting…">
        {existing ? "Update review" : "Post review"}
      </SubmitButton>
    </form>
  );
}

/** Owner: post or edit the public reply. */
export function ReplyForm({ id, existing, returnTo }: { id: string; existing: string | null; returnTo: string }) {
  const [result, action] = useActionState<FormState, FormData>(replyToReview, {});
  const [state, check] = useLiveErrors(replySchema, result);
  const [open, setOpen] = useState(false);
  if (!open && !result.error && !result.fieldErrors) {
    return (
      <Button variant={existing ? "ghost" : "secondary"} onClick={() => setOpen(true)}>
        {existing ? "Edit reply" : "Reply"}
      </Button>
    );
  }
  return (
    <form onChange={check} action={action} className="space-y-3" noValidate>
      <FormMessages state={state} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="return_to" value={returnTo} />
      <TextareaField
        id={`reply-${id}`}
        name="reply"
        label="Public reply"
        rows={3}
        maxLength={MAX_REPLY}
        defaultValue={state.values?.reply ?? existing ?? ""}
        errors={state.fieldErrors?.reply}
        hint="Everyone sees this under the review. One reply per review; posting again replaces it."
      />
      <div className="flex flex-wrap gap-2">
        <SubmitButton pendingText="Posting…">{existing ? "Save reply" : "Post reply"}</SubmitButton>
        <Button variant="ghost" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

/** Admin: hide or show a review. */
export function HideReviewButton({ id, hidden, returnTo }: { id: string; hidden: boolean; returnTo: string }) {
  const [state, action] = useActionState<FormState, FormData>(setReviewHidden, {});
  return (
    <form action={action} className="space-y-2">
      <FormMessages state={state} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="hidden" value={hidden ? "false" : "true"} />
      <input type="hidden" name="return_to" value={returnTo} />
      <SubmitButton variant="secondary" pendingText="Saving…">
        {hidden ? "Show review" : "Hide review"}
      </SubmitButton>
    </form>
  );
}

/** Admin: delete a review for good (asks first). */
export function DeleteReviewButton({ id, returnTo }: { id: string; returnTo: string }) {
  const [state, action] = useActionState<FormState, FormData>(deleteReview, {});
  return (
    <form action={action} className="space-y-2">
      <FormMessages state={state} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="return_to" value={returnTo} />
      <DeleteButton
        variant="danger-soft"
        pendingText="Deleting…"
        confirmMessage="Delete this review for good? It can't be brought back. Hiding it can be undone."
      >
        Delete review
      </DeleteButton>
    </form>
  );
}

/** The form stays folded away until asked for: to change a review, or while the booking is still unpaid. */
export function EditReview({ label = "Edit review", ...props }: React.ComponentProps<typeof ReviewForm> & { label?: string }) {
  const [open, setOpen] = useState(false);
  return open ? (
    <ReviewForm {...props} />
  ) : (
    <Button variant="ghost" onClick={() => setOpen(true)}>
      {label}
    </Button>
  );
}
