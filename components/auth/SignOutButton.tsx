"use client";

import { unstable_rethrow } from "next/navigation";
import { useState } from "react";
import { signOut } from "@/lib/auth/actions";
import { forgetPushOnThisDevice } from "@/lib/notifications/push-client";
import { FormError } from "@/components/ui/FormError";
import { SubmitButton } from "@/components/ui/SubmitButton";

export function SignOutButton() {
  const [failed, setFailed] = useState(false);

  async function signOutHere() {
    setFailed(false);
    if (!navigator.onLine) return setFailed(true);
    // Stop this browser's push first, so the next person here doesn't get them.
    await forgetPushOnThisDevice();
    try {
      await signOut();
    } catch (e) {
      unstable_rethrow(e); // the redirect home
      setFailed(true);
    }
  }

  return (
    <form action={signOutHere} className="space-y-1">
      <SubmitButton variant="secondary" fullWidth size="lg" pendingText="Signing out…">
        Sign out
      </SubmitButton>
      <FormError message={failed ? "Couldn't sign out. Check your connection and try again." : undefined} />
    </form>
  );
}
