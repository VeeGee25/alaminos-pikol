"use client";

import { useActionState, useEffect, useId, useRef, type ReactNode } from "react";
import { Icon, type IconName } from "@/components/layout/Icon";
import { Button, type ButtonProps } from "@/components/ui/Button";
import type { FormState } from "@/lib/auth/actions";
import { deleteUser, deleteVenue, setUserRole, setUserSuspended, setVenueSuspended } from "@/lib/admin/actions";
import { DeleteButton } from "@/components/ui/DeleteButton";
import { FormMessages } from "@/components/ui/FormMessages";
import { Label } from "@/components/ui/Label";
import { Select } from "@/components/ui/Select";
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

  useEffect(() => {
    if (!state.error && !state.fieldErrors) dialog.current?.close();
  }, [state]);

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
        className="m-auto w-[min(28rem,calc(100vw-2rem))] space-y-4 rounded-card border border-border bg-surface p-5 text-text shadow-lg backdrop:bg-text/40 open:block"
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
        <div className="flex justify-end gap-2">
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
export function VenueSuspendForm({ venueId, venueName, suspended }: { venueId: string; venueName: string; suspended: boolean }) {
  const [state, action] = useActionState<FormState, FormData>(setVenueSuspended, {});
  return (
    <VenueActionForm
      action={action}
      state={state}
      fields={{ venue_id: venueId, suspended: suspended ? "false" : "true" }}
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

/** Suspend / restore, delete an account and change its role. Hidden for your own account. */
export function UserControls({
  userId,
  name,
  role,
  suspended,
  returnTo,
  leading,
}: {
  userId: string;
  name: string;
  role: "player" | "owner" | "admin";
  suspended: boolean;
  returnTo: string;
  /** Extra control shown first in the row (e.g. Edit email). */
  leading?: ReactNode;
}) {
  const [suspendState, suspendAction] = useActionState<FormState, FormData>(setUserSuspended, {});
  const [roleState, roleAction] = useActionState<FormState, FormData>(setUserRole, {});
  const [deleteState, deleteAction] = useActionState<FormState, FormData>(deleteUser, {});
  const roleId = useId();

  return (
    <div className="space-y-2">
      <FormMessages state={roleState} />
      <FormMessages state={suspendState} />
      <FormMessages state={deleteState} />
      <div className="flex flex-wrap items-center gap-2">
        {leading}
        <form
          action={roleAction}
          className="flex flex-1 items-center gap-2"
          onSubmit={(e) => {
            const next = new FormData(e.currentTarget).get("role");
            if (next === role) {
              e.preventDefault();
              return;
            }
            const warning =
              next === "admin"
                ? `Make ${name} an admin? Admins can see and change everything.`
                : `Change ${name}'s role to ${next}?`;
            if (!window.confirm(warning)) e.preventDefault();
          }}
        >
          <input type="hidden" name="user_id" value={userId} />
          <Label htmlFor={roleId} className="text-sm text-muted">
            Role
          </Label>
          <Select id={roleId} name="role" defaultValue={role} className="min-w-36">
            <option value="player">Player</option>
            <option value="owner">Owner</option>
            <option value="admin">Admin</option>
          </Select>
          <span className="flex-1" />
          <SubmitButton variant="secondary" pendingText="Saving…">
            <Icon name="bookmark" className="h-5 w-5" />
            Save role
          </SubmitButton>
        </form>
        <form
          action={suspendAction}
          onSubmit={(e) => {
            if (!suspended && !window.confirm(`Suspend ${name}? They won't be able to book, join Open Play or review.`)) {
              e.preventDefault();
            }
          }}
        >
          <input type="hidden" name="user_id" value={userId} />
          <input type="hidden" name="suspended" value={suspended ? "false" : "true"} />
          <SubmitButton variant={suspended ? "secondary" : "danger-soft"} pendingText="Saving…">
            <Icon name={suspended ? "check" : "pause"} className="h-5 w-5" />
            {suspended ? "Restore account" : "Suspend account"}
          </SubmitButton>
        </form>
        <form action={deleteAction}>
          <input type="hidden" name="user_id" value={userId} />
          <input type="hidden" name="return_to" value={returnTo} />
          <DeleteButton
            pendingText="Deleting…"
            confirmMessage={
              `Delete ${name}'s account? This can't be undone.\n\n` +
              "Their upcoming bookings are cancelled and the venues told. Their login, email, phone and photo are erased. " +
              'Past bookings and reviews stay, shown as "Deleted user".'
            }
          >
            <Icon name="trash" className="h-5 w-5" />
            Delete account
          </DeleteButton>
        </form>
      </div>
    </div>
  );
}

/**
 * Delete a venue. Never booked: removed for good. With booking history: hidden
 * everywhere, upcoming bookings cancelled, past bookings kept for players'
 * history and stats.
 */
export function VenueDeleteForm({ venueId, venueName, returnTo }: { venueId: string; venueName: string; returnTo: string }) {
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
      warning="This can't be undone. Its upcoming bookings are cancelled and the players told. Past bookings stay in players' history and the stats."
      pendingText="Deleting…"
      destructive
    />
  );
}
