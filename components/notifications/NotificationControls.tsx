"use client";

import { unstable_rethrow } from "next/navigation";
import { useActionState, useState, useTransition, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import type { FormState } from "@/lib/auth/actions";
import { Button } from "@/components/ui/Button";
import { FormError } from "@/components/ui/FormError";
import { Icon } from "@/components/layout/Icon";
import {
  markAllNotificationsRead,
  markNotificationRead,
  markNotificationsUnread,
  openNotification,
} from "@/lib/notifications/actions";
import { reachServer } from "@/lib/reach-server";
import { NO_CONNECTION } from "@/lib/hooks/useSafeActionState";
import { cn } from "@/lib/cn";

/** "Mark all as read", and an Undo for it until the page is left. */
export function MarkAllReadForm({ unread, base }: { unread: number; base: "" | "/owner" }) {
  const [marked, setMarked] = useState<string[]>([]);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();

  function run(call: () => Promise<FormState & { ids?: string[] }>) {
    setError(undefined);
    start(async () => {
      const result = await reachServer(call, {});
      setError(result.error);
      if (!result.error) setMarked((result as { ids?: string[] }).ids ?? []);
    });
  }

  if (unread === 0 && marked.length === 0) return null;
  return (
    <div className="flex flex-col items-end gap-1">
      {unread > 0 ? (
        <Button variant="secondary" disabled={pending} onClick={() => run(() => markAllNotificationsRead(base))}>
          {pending ? "Marking…" : "Mark all as read"}
        </Button>
      ) : (
        <Button variant="secondary" disabled={pending} onClick={() => run(() => markNotificationsUnread(marked, base))}>
          {pending ? "Undoing…" : "Undo mark all as read"}
        </Button>
      )}
      <FormError message={error} />
    </div>
  );
}

/** Opens a notification; a dropped connection is reported here, not as an error page. */
export function OpenNotificationForm({
  id,
  base,
  className,
  children,
}: {
  id: string;
  base: "" | "/owner";
  className?: string;
  children: ReactNode;
}) {
  const [error, action] = useActionState<string | null, FormData>(async (_prev, fd) => {
    try {
      await openNotification(fd);
      return null;
    } catch (e) {
      unstable_rethrow(e); // the redirect to the notification's page
      return NO_CONNECTION;
    }
  }, null);
  return (
    <form action={action} className={className}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="base" value={base} />
      {children}
      {error && (
        <p role="alert" className="px-4 pb-3 text-sm font-medium text-error">
          {error}
        </p>
      )}
    </form>
  );
}

/** Marks one notification read without opening it. */
export function MarkReadButton({ id, title, base }: { id: string; title: string; base: "" | "/owner" }) {
  const [state, action] = useActionState<FormState>(
    (prev) => reachServer(() => markNotificationRead(id, base), prev),
    {},
  );
  return (
    <form action={action} className="-mt-4 px-2 pb-1 text-right">
      <Button type="submit" variant="ghost" className="min-h-11 px-2" aria-label={`Mark as read: ${title}`}>
        <Icon name="check" className="h-4 w-4" />
        Mark as read
      </Button>
      <FormError message={state.error} />
    </form>
  );
}

/** A notification row that shows it was tapped while its link loads. */
export function RowButton({ className, children }: { className?: string; children: ReactNode }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} aria-busy={pending || undefined} className={cn(className, pending && "animate-pulse")}>
      {children}
      {pending && <span className="sr-only">Opening…</span>}
    </button>
  );
}
