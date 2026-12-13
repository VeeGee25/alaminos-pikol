"use client";

import { useActionState, useId } from "react";
import type { FormState } from "@/lib/auth/actions";
import { deleteUser, deleteVenue, setUserRole, setUserSuspended, setVenueSuspended } from "@/lib/admin/actions";
import { FormMessages } from "@/components/ui/FormMessages";
import { Label } from "@/components/ui/Label";
import { Select } from "@/components/ui/Select";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { Textarea } from "@/components/ui/Textarea";

/**
 * Suspend (with an optional note to the owner) or restore a venue. Suspending
 * hides the venue everywhere public and blocks new bookings; it asks first.
 */
export function VenueSuspendForm({ venueId, venueName, suspended }: { venueId: string; venueName: string; suspended: boolean }) {
  const [state, action] = useActionState<FormState, FormData>(setVenueSuspended, {});
  const noteId = useId();
  return (
    <form
      action={action}
      className="space-y-2"
      onSubmit={(e) => {
        if (!suspended && !window.confirm(`Suspend ${venueName}? Players won't see it or be able to book it.`)) {
          e.preventDefault();
        }
      }}
    >
      <FormMessages state={state} />
      <input type="hidden" name="venue_id" value={venueId} />
      <input type="hidden" name="suspended" value={suspended ? "false" : "true"} />
      <details className="group">
        <summary className="cursor-pointer text-sm font-medium text-primary">
          {suspended ? "Add a note to the owner (optional)" : "Add a reason for the owner (optional)"}
        </summary>
        <div className="mt-2 space-y-1">
          <Label htmlFor={noteId} className="sr-only">
            Note to the owner
          </Label>
          <Textarea id={noteId} name="note" rows={2} maxLength={500} defaultValue={state.values?.note} />
        </div>
      </details>
      <SubmitButton variant={suspended ? "secondary" : "danger"} pendingText="Saving…">
        {suspended ? "Restore venue" : "Suspend venue"}
      </SubmitButton>
    </form>
  );
}

/** Suspend / restore, delete an account and change its role. Hidden for your own account. */
export function UserControls({
  userId,
  name,
  role,
  suspended,
  returnTo,
}: {
  userId: string;
  name: string;
  role: "player" | "owner" | "admin";
  suspended: boolean;
  returnTo: string;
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
      <div className="flex flex-wrap items-end gap-2">
        <form
          action={roleAction}
          className="flex items-end gap-2"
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
          <div>
            <Label htmlFor={roleId} className="text-xs text-muted">
              Role
            </Label>
            <Select id={roleId} name="role" defaultValue={role} className="min-w-28">
              <option value="player">Player</option>
              <option value="owner">Owner</option>
              <option value="admin">Admin</option>
            </Select>
          </div>
          <SubmitButton variant="secondary" pendingText="Saving…">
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
          <SubmitButton variant={suspended ? "secondary" : "danger"} pendingText="Saving…">
            {suspended ? "Restore account" : "Suspend account"}
          </SubmitButton>
        </form>
        <form
          action={deleteAction}
          onSubmit={(e) => {
            const ok = window.confirm(
              `Delete ${name}'s account? This can't be undone.\n\n` +
                "Their upcoming bookings are cancelled and the venues told. Their login, email, phone and photo are erased. " +
                'Past bookings and reviews stay, shown as "Deleted user".',
            );
            if (!ok) e.preventDefault();
          }}
        >
          <input type="hidden" name="user_id" value={userId} />
          <input type="hidden" name="return_to" value={returnTo} />
          <SubmitButton variant="danger" pendingText="Deleting…">
            Delete account
          </SubmitButton>
        </form>
      </div>
    </div>
  );
}

/**
 * Delete a venue, with an optional note to the owner. Never booked: removed
 * for good. With booking history: hidden everywhere, upcoming bookings
 * cancelled, past bookings kept for players' history and stats.
 */
export function VenueDeleteForm({ venueId, venueName, returnTo }: { venueId: string; venueName: string; returnTo: string }) {
  const [state, action] = useActionState<FormState, FormData>(deleteVenue, {});
  const noteId = useId();
  return (
    <form
      action={action}
      className="space-y-2"
      onSubmit={(e) => {
        const ok = window.confirm(
          `Delete ${venueName}? This can't be undone.\n\n` +
            "Its upcoming bookings are cancelled and the players told. Past bookings stay in players' history and the stats.",
        );
        if (!ok) e.preventDefault();
      }}
    >
      <FormMessages state={state} />
      <input type="hidden" name="venue_id" value={venueId} />
      <input type="hidden" name="return_to" value={returnTo} />
      <details className="group">
        <summary className="cursor-pointer text-sm font-medium text-primary">Add a reason for the owner (optional)</summary>
        <div className="mt-2 space-y-1">
          <Label htmlFor={noteId} className="sr-only">
            Reason for the owner
          </Label>
          <Textarea id={noteId} name="note" rows={2} maxLength={500} defaultValue={state.values?.note} />
        </div>
      </details>
      <SubmitButton variant="danger" pendingText="Deleting…">
        Delete venue
      </SubmitButton>
    </form>
  );
}
