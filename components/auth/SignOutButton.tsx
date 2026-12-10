"use client";

import { signOut } from "@/lib/auth/actions";
import { forgetPushOnThisDevice } from "@/lib/notifications/push-client";
import { SubmitButton } from "@/components/ui/SubmitButton";

async function signOutHere() {
  // Stop this browser's push first, so the next person here doesn't get them.
  await forgetPushOnThisDevice();
  await signOut();
}

export function SignOutButton() {
  return (
    <form action={signOutHere}>
      <SubmitButton variant="secondary" fullWidth size="lg" pendingText="Signing out…">
        Sign out
      </SubmitButton>
    </form>
  );
}
