"use client";

import { useActionState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import type { FormState } from "@/lib/auth/actions";
import { FormMessages } from "@/components/ui/FormMessages";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { markAllNotificationsRead } from "@/lib/notifications/actions";
import { reachServer } from "@/lib/reach-server";
import { cn } from "@/lib/cn";

export function MarkAllReadForm() {
  const [state, action] = useActionState<FormState>((prev) => reachServer(markAllNotificationsRead, prev), {});
  return (
    <form action={action} className="space-y-2">
      <SubmitButton variant="secondary" pendingText="Marking…">
        Mark all as read
      </SubmitButton>
      <FormMessages state={state} />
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
