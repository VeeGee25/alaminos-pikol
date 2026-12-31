"use client";

import { useActionState, useEffect, useId, useRef, type ReactNode, type RefObject } from "react";
import { ClaimLink } from "@/components/admin/ClaimLink";
import { EditEmailDialog } from "@/components/admin/EditOwnerEmail";
import { Icon, type IconName } from "@/components/layout/Icon";
import { RowMenu } from "@/components/owner/RowMenu";
import { Avatar } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { DeleteButton } from "@/components/ui/DeleteButton";
import { FormMessages } from "@/components/ui/FormMessages";
import { Label } from "@/components/ui/Label";
import { Select } from "@/components/ui/Select";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { cancelClaimLink, createClaimLink, deleteUser, setOwnerEmail, setUserRole, setUserSuspended, type ClaimLinkState } from "@/lib/admin/actions";
import type { UserRole } from "@/lib/admin/queries";
import type { FormState } from "@/lib/auth/actions";

const ROLE: Record<UserRole, { label: string; icon: IconName; classes: string }> = {
  player: { label: "Player", icon: "user", classes: "bg-border/50 text-muted" },
  owner: { label: "Owner", icon: "crown", classes: "bg-primary-light text-primary" },
  admin: { label: "Admin", icon: "shield", classes: "bg-accent text-on-accent" },
};

const MENU_ITEM = "!justify-start !gap-3 !rounded-lg !px-3";

export interface UserCardProps {
  userId: string;
  fullName: string | null;
  /** Already passed through displayEmail. */
  email: string;
  /** What the email field starts with: empty for a placeholder address. */
  editableEmail: string;
  mobile: string | null;
  avatarUrl?: string;
  role: UserRole;
  suspended: boolean;
  joined: string;
  lastSignIn: string | null;
  bookings: number;
  noShows: number;
  venues: number;
  /** Set while the account is waiting to be claimed. */
  claim?: { active: boolean };
  isSelf: boolean;
  returnTo: string;
}

/** One account on the admin Users page: a short summary, with the rest behind "View details" and the menu. */
export function UserCard(props: UserCardProps) {
  const { userId, fullName, email, role, suspended, claim, isSelf } = props;
  const name = fullName || email || "Unnamed user";

  const [suspendState, suspendAction] = useActionState<FormState, FormData>(setUserSuspended, {});
  const [deleteState, deleteAction] = useActionState<FormState, FormData>(deleteUser, {});
  const [made, createLink] = useActionState<ClaimLinkState, FormData>(createClaimLink, {});
  const [cancelled, cancelLink] = useActionState<FormState, FormData>(cancelClaimLink, {});
  const [emailState, emailAction] = useActionState<FormState, FormData>(setOwnerEmail, {});

  const root = useRef<HTMLLIElement>(null);
  const details = useRef<HTMLDialogElement>(null);
  const emailDialog = useRef<HTMLDialogElement>(null);

  const canClaim = Boolean(claim) && role === "owner" && !suspended;
  const hasMenu = canClaim || !isSelf;

  function closeMenu() {
    const menu = root.current?.querySelector("details");
    if (!menu?.open) return;
    menu.open = false;
    menu.querySelector("summary")?.focus();
  }

  // The menu stays open while an action runs (so its button can say so), then closes to show the result.
  useEffect(closeMenu, [suspendState, deleteState, made, cancelled]);

  return (
    <li ref={root}>
      <Card className="space-y-4 sm:px-6">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <div className="flex min-w-0 flex-1 basis-64 items-center gap-4">
            <Avatar src={props.avatarUrl} name={fullName ?? email} className="!h-14 !w-14 shrink-0 !rounded-2xl text-lg" />
            <div className="min-w-0">
              <h2 className="break-words text-lg font-bold leading-tight">
                {fullName || <span className="text-muted">No name yet</span>}
                {isSelf && <span className="ml-2 text-sm font-normal text-muted">(you)</span>}
              </h2>
              <p className="break-all text-sm text-muted">{email}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <RoleBadge role={role} />
            {suspended && <Badge tone="error" className="!px-3 !py-1.5">Suspended</Badge>}
            {claim && <Badge tone="neutral" className="!px-3 !py-1.5">Not claimed</Badge>}
          </div>
          <div className="flex w-full items-center gap-2 sm:ml-auto sm:w-auto">
            <Button className="flex-1 sm:flex-none" aria-haspopup="dialog" aria-label={`View details for ${name}`} onClick={() => details.current?.showModal()}>
              View details
            </Button>
            {hasMenu && (
              <RowMenu label={`More actions for ${name}`} icon="dotsHorizontal" summaryClassName="border border-border" stayOpen>
                {canClaim && (
                  <>
                    <form action={createLink}>
                      <input type="hidden" name="user_id" value={userId} />
                      <SubmitButton variant="ghost" fullWidth className={`${MENU_ITEM} !text-text`} pendingText="Making…">
                        <Icon name="copy" />
                        New claim link
                      </SubmitButton>
                    </form>
                    {claim?.active && (
                      <form action={cancelLink}>
                        <input type="hidden" name="user_id" value={userId} />
                        <SubmitButton variant="ghost" fullWidth className={`${MENU_ITEM} !text-text`} pendingText="Cancelling…">
                          <Icon name="xCircle" />
                          Cancel claim link
                        </SubmitButton>
                      </form>
                    )}
                  </>
                )}
                {!isSelf && (
                  <>
                    <Button
                      variant="ghost"
                      fullWidth
                      className={`${MENU_ITEM} !text-text`}
                      aria-haspopup="dialog"
                      onClick={() => {
                        closeMenu();
                        emailDialog.current?.showModal();
                      }}
                    >
                      <Icon name="pencil" />
                      Edit email
                    </Button>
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
                      <SubmitButton variant="ghost" fullWidth className={`${MENU_ITEM} ${suspended ? "!text-text" : "!text-error hover:!bg-error-soft"}`} pendingText="Saving…">
                        <Icon name={suspended ? "check" : "pause"} />
                        {suspended ? "Restore account" : "Suspend account"}
                      </SubmitButton>
                    </form>
                    <form action={deleteAction} className="mt-1 border-t border-border pt-1">
                      <input type="hidden" name="user_id" value={userId} />
                      <input type="hidden" name="return_to" value={props.returnTo} />
                      <DeleteButton
                        variant="ghost"
                        fullWidth
                        className={`${MENU_ITEM} !text-error hover:!bg-error-soft`}
                        pendingText="Deleting…"
                        confirmMessage={
                          `Delete ${name}'s account? This can't be undone.\n\n` +
                          "Their upcoming bookings are cancelled and the venues told. Their login, email, phone and photo are erased. " +
                          'Past bookings and reviews stay, shown as "Deleted user".'
                        }
                      >
                        <Icon name="trash" />
                        Delete account
                      </DeleteButton>
                    </form>
                  </>
                )}
              </RowMenu>
            )}
          </div>
        </div>

        <FormMessages state={suspendState} />
        <FormMessages state={deleteState} />
        <FormMessages state={made} />
        <FormMessages state={cancelled} />
        <FormMessages state={emailState} />
        {made.claim && canClaim && claim?.active && <ClaimLink key={made.claim.url} url={made.claim.url} />}

        <dl className="grid grid-cols-3 divide-x divide-border border-t border-border pt-4">
          <Stat icon="calendar" label="Bookings" value={props.bookings} />
          <Stat icon="eyeOff" label="No-shows" value={props.noShows} bad={props.noShows > 0} />
          <Stat icon="pin" label="Venues" value={props.venues} />
        </dl>
      </Card>

      <DetailsDialog {...props} name={name} dialog={details} />
      {!isSelf && (
        <EditEmailDialog
          dialog={emailDialog}
          userId={userId}
          email={props.editableEmail}
          invite={role === "owner" && !props.lastSignIn}
          result={emailState}
          action={emailAction}
        />
      )}
    </li>
  );
}

function RoleBadge({ role }: { role: UserRole }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ${ROLE[role].classes}`}>
      <Icon name={ROLE[role].icon} className="h-4 w-4" />
      {ROLE[role].label}
    </span>
  );
}

function Stat({ icon, label, value, bad }: { icon: IconName; label: string; value: number; bad?: boolean }) {
  return (
    <div className="flex flex-col items-center gap-1 px-2 text-center sm:flex-row sm:gap-3 sm:px-5 sm:text-left sm:first:pl-0">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-light text-primary">
        <Icon name={icon} />
      </span>
      <dt className="text-sm text-muted">{label}</dt>
      <dd className={`text-base font-bold ${bad ? "text-error" : ""}`}>{value}</dd>
    </div>
  );
}

/** Everything about the account, and its role. */
function DetailsDialog({ dialog, name, ...u }: UserCardProps & { name: string; dialog: RefObject<HTMLDialogElement | null> }) {
  const [roleState, roleAction] = useActionState<FormState, FormData>(setUserRole, {});
  const titleId = useId();
  const roleId = useId();

  const rows: [string, ReactNode][] = [
    ["Email", u.email || "None"],
    [
      "Mobile number",
      u.mobile ? (
        <a href={`tel:${u.mobile}`} className="text-primary hover:underline">
          {u.mobile}
        </a>
      ) : (
        "None"
      ),
    ],
    ["Status", [u.suspended ? "Suspended" : "Active", u.claim ? "Not claimed" : ""].filter(Boolean).join(" · ")],
    ["Joined", u.joined],
    ["Last sign-in", u.lastSignIn ?? "Never"],
    ["Bookings", u.bookings],
    ["No-shows", u.noShows],
    ["Venues", u.venues],
  ];

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      className="m-auto w-[min(32rem,calc(100vw-2rem))] space-y-4 rounded-card border border-border bg-surface p-5 text-text shadow-lg backdrop:bg-text/40 open:block"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-2">
          <h2 id={titleId} className="break-words text-lg font-bold">
            {name}
          </h2>
          <RoleBadge role={u.role} />
        </div>
        <Button variant="ghost" className="w-11 shrink-0 !px-0 !text-muted" aria-label="Close" onClick={() => dialog.current?.close()}>
          <Icon name="x" />
        </Button>
      </div>
      <dl className="divide-y divide-border text-sm">
        {rows.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-4 py-2">
            <dt className="shrink-0 text-muted">{label}</dt>
            <dd className="min-w-0 break-all text-right font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
      {!u.isSelf && (
        <div className="space-y-2 border-t border-border pt-4">
          <FormMessages state={roleState} />
          <form
            action={roleAction}
            className="flex flex-wrap items-center gap-2"
            onSubmit={(e) => {
              const next = new FormData(e.currentTarget).get("role");
              if (next === u.role) {
                e.preventDefault();
                return;
              }
              const warning =
                next === "admin" ? `Make ${name} an admin? Admins can see and change everything.` : `Change ${name}'s role to ${next}?`;
              if (!window.confirm(warning)) e.preventDefault();
            }}
          >
            <input type="hidden" name="user_id" value={u.userId} />
            <Label htmlFor={roleId} className="text-sm text-muted">
              Role
            </Label>
            <Select id={roleId} name="role" defaultValue={u.role} className="min-w-36 flex-1">
              <option value="player">Player</option>
              <option value="owner">Owner</option>
              <option value="admin">Admin</option>
            </Select>
            <SubmitButton variant="secondary" pendingText="Saving…">
              <Icon name="bookmark" />
              Save role
            </SubmitButton>
          </form>
        </div>
      )}
    </dialog>
  );
}
