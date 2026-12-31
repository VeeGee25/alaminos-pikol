"use client";

import { useActionState, useEffect, useId, useRef, type ReactNode } from "react";
import { Icon, type IconName } from "@/components/layout/Icon";
import { Button, type ButtonProps } from "@/components/ui/Button";
import type { FormState } from "@/lib/auth/actions";
import { deleteVenue, setVenueSuspended } from "@/lib/admin/actions";
import { DeleteButton } from "@/components/ui/DeleteButton";
import { FormMessages } from "@/components/ui/FormMessages";
import { Label } from "@/components/ui/Label";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { Textarea } from "@/components/ui/Textarea";

/**
 * A venue action button that opens a dialog to confirm it, with an optional
 * note to the owner. The dialog stays open if the action fails.
 */
function VenueActionForm({
  action,
  state,
  fields,
  trigger,
  icon,
  variant,
  title,
  warning,
  pendingText,
  destructive,
}: {
  action: (fd: FormData) => void;
  state: FormState;
  fields: Record<string, string>;
  trigger: string;
  icon: IconName;
  variant: ButtonProps["variant"];
  title: string;
  warning: ReactNode;
  pendingText: string;
  /** Final button needs a 3-second hold on touch devices. */
  destructive?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const noteId = useId();
  const titleId = useId();

  const fieldKey = Object.values(fields).join();
  // Saved: the page comes back with new values, or without this row at all.
  useEffect(() => {
    if (!state.error && !state.fieldErrors) dialog.current?.close();
  }, [state, fieldKey]);

  return (
    <form action={action}>
      {!state.error && <FormMessages state={state} />}
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <Button variant={variant} fullWidth aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>
        <Icon name={icon} />
        {trigger}
      </Button>
      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        className="m-auto w-[min(28rem,calc(100vw-2rem))] text-base space-y-4 rounded-card border border-border bg-surface p-5 text-text shadow-lg backdrop:bg-text/40 open:block"
      >
        <h2 id={titleId} className="text-lg font-bold">
          {title}
        </h2>
        <p className="text-sm text-muted">{warning}</p>
        {state.error && <FormMessages state={state} />}
        <div className="space-y-1">
          <Label htmlFor={noteId}>Note to the owner (optional)</Label>
          <Textarea id={noteId} name="note" rows={2} maxLength={500} defaultValue={state.values?.note} />
        </div>
        <div className="flex items-start justify-end gap-2">
          <Button variant="secondary" onClick={() => dialog.current?.close()}>
            Cancel
          </Button>
          {destructive ? (
            <DeleteButton pendingText={pendingText}>{trigger}</DeleteButton>
          ) : (
            <SubmitButton variant={variant === "secondary" ? "primary" : "danger"} pendingText={pendingText}>
              {trigger}
            </SubmitButton>
          )}
        </div>
      </dialog>
    </form>
  );
}

/** Suspend or restore a venue. Suspending hides it everywhere public and blocks new bookings. */
export function VenueSuspendForm({
  venueId,
  venueName,
  suspended,
  returnTo,
}: {
  venueId: string;
  venueName: string;
  suspended: boolean;
  returnTo: string;
}) {
  const [state, action] = useActionState<FormState, FormData>(setVenueSuspended, {});
  return (
    <VenueActionForm
      action={action}
      state={state}
      fields={{ venue_id: venueId, suspended: suspended ? "false" : "true", return_to: returnTo }}
      trigger={suspended ? "Restore venue" : "Suspend venue"}
      icon={suspended ? "check" : "pause"}
      variant="secondary"
      title={`${suspended ? "Restore" : "Suspend"} ${venueName}?`}
      warning={
        suspended
          ? "Players will be able to see and book it again if it is published."
          : "Players won't see it or be able to book it. Bookings already made stay, and the owner is notified."
      }
      pendingText="Saving…"
    />
  );
}

/**
 * Delete a venue. Never booked: removed for good. With booking history: hidden
 * everywhere, upcoming bookings cancelled, past bookings kept for players'
 * history and stats.
 */
export function VenueDeleteForm({
  venueId,
  venueName,
  returnTo,
  upcoming,
}: {
  venueId: string;
  venueName: string;
  returnTo: string;
  upcoming: number;
}) {
  const [state, action] = useActionState<FormState, FormData>(deleteVenue, {});
  return (
    <VenueActionForm
      action={action}
      state={state}
      fields={{ venue_id: venueId, return_to: returnTo }}
      trigger="Delete venue"
      icon="trash"
      variant="danger-soft"
      title={`Delete ${venueName}?`}
      warning={`This can't be undone. ${
        upcoming ? `${upcoming} upcoming ${upcoming === 1 ? "booking is" : "bookings are"} cancelled and the players told.` : "It has no upcoming app bookings."
      } Past bookings stay in players' history and the stats.`}
      pendingText="Deleting…"
      destructive
    />
  );
}
