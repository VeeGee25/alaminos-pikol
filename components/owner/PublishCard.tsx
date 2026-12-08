"use client";

import { useActionState } from "react";
import type { FormState } from "@/lib/auth/actions";
import { setVenuePublished } from "@/lib/owner/actions";
import { FormMessages } from "@/components/ui/FormMessages";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { cn } from "@/lib/cn";

export interface ChecklistItem {
  label: string;
  done: boolean;
  required: boolean;
  href: string;
}

export function PublishCard({
  venueId,
  published,
  suspended,
  checklist,
}: {
  venueId: string;
  published: boolean;
  suspended: boolean;
  checklist: ChecklistItem[];
}) {
  const [state, action] = useActionState<FormState, FormData>(setVenuePublished, {});
  const ready = checklist.every((c) => !c.required || c.done);

  return (
    <div className="space-y-4">
      <FormMessages state={state} />
      {suspended ? (
        <p className="text-sm">
          An admin suspended this venue, so players can&apos;t see it. Contact support to resolve it.
        </p>
      ) : (
        <p className="text-sm text-muted">
          {published
            ? "Players can find and book this venue."
            : "Your venue is a draft. Players can't see it until you publish."}
        </p>
      )}
      <ul className="space-y-1.5">
        {checklist.map((c) => (
          <li key={c.label} className="flex items-start gap-2 text-sm">
            <span
              aria-hidden="true"
              className={cn(
                "mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs font-bold",
                c.done ? "bg-primary text-on-primary" : "border-2 border-border",
              )}
            >
              {c.done ? "✓" : ""}
            </span>
            <span>
              <span className="sr-only">{c.done ? "Done: " : "To do: "}</span>
              {c.done ? (
                c.label
              ) : (
                <a href={c.href} className="font-medium text-primary underline-offset-2 hover:underline">
                  {c.label}
                </a>
              )}
              {!c.required && <span className="text-muted"> (recommended)</span>}
            </span>
          </li>
        ))}
      </ul>
      {!suspended && (
        <form action={action}>
          <input type="hidden" name="venue_id" value={venueId} />
          <input type="hidden" name="publish" value={published ? "false" : "true"} />
          {published ? (
            <SubmitButton variant="secondary" pendingText="Saving…">
              Unpublish venue
            </SubmitButton>
          ) : (
            <SubmitButton disabled={!ready} pendingText="Publishing…">
              Publish venue
            </SubmitButton>
          )}
          {!published && !ready && <p className="mt-2 text-xs text-muted">Finish the required steps to publish.</p>}
        </form>
      )}
    </div>
  );
}
