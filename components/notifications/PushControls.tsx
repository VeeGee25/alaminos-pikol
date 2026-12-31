"use client";

import { useActionState, useEffect, useState, useSyncExternalStore, useTransition } from "react";
import type { FormState } from "@/lib/auth/actions";
import { sendTestNotification, updateNotificationPreferences } from "@/lib/notifications/actions";
import { emailNotificationsEnabled } from "@/lib/env";
import { isIos, usePushSubscription, type PushState } from "@/lib/notifications/push-client";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Toggle } from "@/components/ui/Toggle";
import { FormMessages } from "@/components/ui/FormMessages";
import { Icon } from "@/components/layout/Icon";
import { SubmitButton } from "@/components/ui/SubmitButton";

const subscribeNoop = () => () => {};
/** True on iPhone/iPad Safari when not opened from the Home Screen. */
function useIosOutsideApp() {
  return useSyncExternalStore(
    subscribeNoop,
    () => isIos() && !window.matchMedia("(display-mode: standalone)").matches,
    () => false,
  );
}

/** Why push can't be turned on here, or null when it can. */
function blockedReason(state: PushState, iosOutsideApp: boolean): string | null {
  if (state === "unconfigured") return "Push notifications aren't set up on this server yet.";
  if (state === "unsupported") {
    return iosOutsideApp
      ? "On iPhone and iPad, add this site to your Home Screen (Share → Add to Home Screen), open it from there, then turn on notifications."
      : "This browser doesn't support push notifications. Try Chrome, Edge, Firefox or Safari.";
  }
  if (state === "denied") {
    return "Notifications are blocked for this site. Allow them in your browser's site settings, then reload this page.";
  }
  return null;
}

/** Settings: email/push preferences, push on this device, and a test. */
export function NotificationSettings({ emailEnabled, pushEnabled }: { emailEnabled: boolean; pushEnabled: boolean }) {
  const [state, action] = useActionState<FormState, FormData>(updateNotificationPreferences, {});
  const push = usePushSubscription();
  const iosOutsideApp = useIosOutsideApp();
  const blocked = blockedReason(push.state, iosOutsideApp);
  const [test, setTest] = useState<{ error?: string; message?: string }>({});
  const [testing, startTest] = useTransition();

  return (
    <div className="space-y-5">
      <form action={action} className="space-y-1">
        <FormMessages state={state} />
        {emailNotificationsEnabled ? (
          <Toggle
            name="email_enabled"
            defaultChecked={emailEnabled}
            label="Email"
            hint="Booking requests, confirmations, cancellations and reminders, sent to your sign-in email."
          />
        ) : (
          // Email isn't set up: hide the choice but keep the saved one for when it is.
          <input type="hidden" name="email_enabled" value={emailEnabled ? "on" : ""} />
        )}
        <Toggle
          name="push_enabled"
          defaultChecked={pushEnabled}
          label="Push notifications"
          hint="Pop-up alerts on the devices where you turn them on below."
        />
        <SubmitButton variant="secondary" pendingText="Saving…">
          Save
        </SubmitButton>
      </form>

      <div className="space-y-3 border-t border-border pt-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold">Push on this device</p>
            <p className="text-xs text-muted">
              {push.state === "on" ? "On. This browser will show alerts." : push.state === "loading" ? "Checking…" : "Off"}
            </p>
          </div>
          {push.state === "on" ? (
            <Button variant="secondary" onClick={push.disable} disabled={push.busy}>
              {push.busy ? "Turning off…" : "Turn off"}
            </Button>
          ) : push.state === "off" ? (
            <Button onClick={push.enable} disabled={push.busy}>
              {push.busy ? "Turning on…" : "Turn on"}
            </Button>
          ) : null}
        </div>
        {blocked && <Alert tone="warning">{blocked}</Alert>}
        {push.error && <Alert tone="error">{push.error}</Alert>}
      </div>

      <div className="space-y-2 border-t border-border pt-4">
        <p className="text-sm text-muted">Check that alerts reach you: send yourself a test.</p>
        <Button
          variant="ghost"
          disabled={testing}
          onClick={() => startTest(async () => setTest(await sendTestNotification()))}
        >
          <Icon name="bell" />
          {testing ? "Sending…" : "Send a test notification"}
        </Button>
        <FormMessages state={test} />
      </div>
    </div>
  );
}

const PUSH_PROMPT_KEY = "pikol-push-prompt-later";

/**
 * Owner dashboard: a prominent prompt to turn on push on this device, since a
 * request must be answered within 5 minutes. Hidden once push is on.
 */
export function OwnerPushPrompt() {
  const push = usePushSubscription();
  const iosOutsideApp = useIosOutsideApp();
  // Read after mount; storage can be unavailable in private windows.
  const [dismissed, setDismissed] = useState(true);
  useEffect(() => {
    let until = 0;
    try {
      until = Number(localStorage.getItem(PUSH_PROMPT_KEY) ?? 0);
    } catch {}
    const t = setTimeout(() => setDismissed(Date.now() < until), 0);
    return () => clearTimeout(t);
  }, []);
  function later() {
    try {
      localStorage.setItem(PUSH_PROMPT_KEY, String(Date.now() + 7 * 24 * 3600 * 1000));
    } catch {}
    setDismissed(true);
  }
  if (dismissed || push.state === "loading" || push.state === "on" || push.state === "unconfigured") return null;
  const blocked = blockedReason(push.state, iosOutsideApp);

  return (
    <section
      aria-labelledby="push-prompt-heading"
      className="flex flex-col gap-3 rounded-card border-2 border-pending/40 bg-pending-soft p-4 sm:flex-row sm:items-center"
    >
      <Icon name="bell" className="h-8 w-8 shrink-0 text-pending" />
      <div className="min-w-0 flex-1">
        <h2 id="push-prompt-heading" className="font-semibold text-pending">
          Turn on notifications for new requests
        </h2>
        <p className="mt-0.5 text-sm text-text">
          {blocked ?? "You have 5 minutes to answer each booking request. Get an alert on this device even when this page is closed."}
        </p>
        {push.error && <p className="mt-1 text-sm font-medium text-error">{push.error}</p>}
      </div>
      {push.state === "off" && (
        <Button onClick={push.enable} disabled={push.busy} className="shrink-0">
          {push.busy ? "Turning on…" : "Turn on"}
        </Button>
      )}
      <Button variant="ghost" onClick={later} className="shrink-0">
        Not now
      </Button>
    </section>
  );
}
