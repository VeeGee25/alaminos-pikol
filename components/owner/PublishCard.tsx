"use client";

import { useActionState, useOptimistic } from "react";
import { useFormStatus } from "react-dom";
import type { FormState } from "@/lib/auth/actions";
import Link from "next/link";
import { reachServer } from "@/lib/reach-server";
import { setVenuePublished } from "@/lib/owner/actions";
import { Icon } from "@/components/layout/Icon";
import { FormMessages } from "@/components/ui/FormMessages";
import { cn } from "@/lib/cn";

export interface ChecklistItem {
  label: string;
  done: boolean;
  required: boolean;
  href: string;
  /** Without it players can't book, published or not. */
  booking?: boolean;
}

const LIVE_EFFECTS = [
  "Show the venue on the map",
  "List in search results",
  "Accept online bookings",
  "Show price and availability",
  "Allow players to leave reviews",
];

function Switch({ on, disabled }: { on: boolean; disabled: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      role="switch"
      aria-checked={on}
      aria-label="Published"
      disabled={disabled || pending}
      onClick={(e) => {
        if (on && !window.confirm("Hide this venue? Players won't be able to find or book it until you publish it again.")) e.preventDefault();
      }}
      className="flex min-h-11 shrink-0 items-center disabled:cursor-not-allowed disabled:opacity-50"
    >
      <span className={cn("flex h-8 w-14 items-center rounded-full p-1 transition-colors", on ? "justify-end bg-primary" : "justify-start bg-closed/40")}>
        <span className="h-6 w-6 rounded-full bg-surface shadow" />
      </span>
    </button>
  );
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
  const [state, formAction] = useActionState<FormState, FormData>((prev, fd) => reachServer(() => setVenuePublished(prev, fd), {}), {});
  // Flip the switch immediately; it settles to the saved value (or reverts on error) when the action ends.
  const [shown, setShown] = useOptimistic(published);
  async function action(fd: FormData) {
    setShown(fd.get("publish") === "true");
    await formAction(fd);
  }
  const ready = checklist.every((c) => !c.required || c.done);
  const live = published && !suspended;
  const blockers = live ? checklist.filter((c) => c.booking && !c.done) : [];
  const blocked = blockers.length > 0;
  const todo = checklist.filter((c) => !c.done && !blockers.includes(c));
  const items: ChecklistItem[] = !live
    ? checklist
    : blocked
      ? blockers
      : LIVE_EFFECTS.map((label) => ({ label, done: true, required: true, href: "" }));

  return (
    <div className="space-y-4 rounded-card bg-primary-light/40 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <Icon name="eye" className="mt-0.5 h-6 w-6 shrink-0 text-primary" />
          <div>
            <h2 id="publish-title" className="text-lg font-semibold">
              Publish
            </h2>
            <p className="text-sm text-muted">
              {suspended
                ? "An admin suspended this venue, so players can't see it. Contact support to resolve it."
                : published
                  ? blocked
                    ? "Players can find this venue, but they can't book it yet. Finish these:"
                    : "Players can find and book this venue."
                  : ready
                    ? "Your venue is a draft. Switch it on to publish."
                    : "Your venue is a draft. Finish the required steps to publish."}
            </p>
          </div>
        </div>
        <form action={action} className="flex items-center gap-3">
          <input type="hidden" name="venue_id" value={venueId} />
          <input type="hidden" name="publish" value={shown ? "false" : "true"} />
          <span className="text-sm font-semibold">{shown ? "Published" : "Draft"}</span>
          <Switch on={shown} disabled={suspended || (!published && !ready)} />
        </form>
      </div>
      <FormMessages state={state} />
      <details open={!live || blocked || todo.length > 0} key={String(live && !blocked && todo.length === 0)}>
        <summary className={cn("flex min-h-11 cursor-pointer items-center text-sm font-semibold text-primary", (!live || blocked) && "hidden")}>
          What publishing turns on
        </summary>
        <ul className="space-y-1.5">
          {items.map((c) => (
            <li key={c.label} className="flex items-start gap-2 text-sm">
              <span
                aria-hidden="true"
                className={cn(
                  "mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full",
                  c.done ? "bg-leaf text-on-primary" : "border-2 border-border bg-surface",
                )}
              >
                {c.done && <Icon name="check" className="h-3 w-3" />}
              </span>
              <span>
                {!live && <span className="sr-only">{c.done ? "Done: " : "To do: "}</span>}
                {c.done ? (
                  c.label
                ) : (
                  <Link href={c.href} className="inline-flex min-h-11 items-center font-medium text-primary underline underline-offset-2">
                    {c.label}
                  </Link>
                )}
                {!c.required && !blocked && <span className="text-muted">{c.booking ? " (needed to take bookings)" : " (recommended)"}</span>}
              </span>
            </li>
          ))}
          {live &&
            todo.map((c) => (
              <li key={c.label} className="text-sm">
                <Link href={c.href} className="inline-flex min-h-11 items-center font-medium text-pending underline underline-offset-2">
                  To do: {c.label}
                </Link>
              </li>
            ))}
        </ul>
      </details>
    </div>
  );
}
