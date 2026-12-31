"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/layout/Icon";
import { APP_NAME } from "@/lib/config";
import { installPlatform, type InstallPlatform } from "@/lib/pwa/install";

/** Chrome's own install offer (not in the TypeScript DOM types). */
interface InstallEvent extends Event {
  prompt(): Promise<unknown>;
}

/** Set once dismissed. Lasts as long as the tab or app is open, so it asks again next time. */
const DISMISSED = "install-prompt-dismissed";

let offer: InstallEvent | null = null;
const listeners = new Set<() => void>();

function setOffer(next: InstallEvent | null) {
  offer = next;
  listeners.forEach((listener) => listener());
}

// As soon as this loads: the browser may make its offer before React is ready.
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    setOffer(event as InstallEvent);
  });
  window.addEventListener("appinstalled", () => {
    setOffer(null);
    dismiss();
  });
}

function dismiss() {
  try {
    sessionStorage.setItem(DISMISSED, "1");
  } catch {
    // Storage blocked: it just shows again on the next page load.
  }
  listeners.forEach((listener) => listener());
}

function dismissed() {
  try {
    return sessionStorage.getItem(DISMISSED) === "1";
  } catch {
    return false;
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Which instructions to give, or null when there's nothing to suggest. */
function currentPlatform(): InstallPlatform | null {
  if (dismissed() || window.matchMedia("(display-mode: standalone)").matches) return null;
  return installPlatform(navigator.userAgent, navigator.maxTouchPoints);
}

const steps: Record<InstallPlatform, string> = {
  ios: "Tap the Share button (it may be inside the ••• menu), then “Add to Home Screen”.",
  android: "Open the browser menu (⋮), then tap “Add to Home screen” or “Install app”.",
  "in-app": "This in-app browser can't add it. Open the menu, choose “Open in browser”, then add it from there.",
};

/**
 * Suggests adding the site to the Home Screen, each time it's opened in a phone
 * or tablet browser. Never shown inside the installed app.
 */
export function InstallPrompt() {
  const platform = useSyncExternalStore(subscribe, currentPlatform, () => null);
  const install = useSyncExternalStore(subscribe, () => offer, () => null);
  const [ready, setReady] = useState(false);

  // Let the page appear first.
  useEffect(() => {
    const timer = setTimeout(() => setReady(true), 1500);
    return () => clearTimeout(timer);
  }, []);

  if (!ready || !platform) return null;

  async function add() {
    const event = offer;
    if (!event) return;
    // An offer can be used only once.
    setOffer(null);
    await event.prompt();
    dismiss();
  }

  return (
    <aside
      aria-label="Add to Home Screen"
      className="fixed inset-x-3 bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-50 mx-auto max-w-md rounded-card border border-border bg-surface p-4 shadow-lg md:bottom-4"
    >
      <div className="flex items-start gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element -- a small static icon */}
        <img src="/icons/icon-192.png" alt="" width={44} height={44} className="rounded-xl" />
        <div className="min-w-0 flex-1">
          <p className="font-bold">Add {APP_NAME} to your Home Screen</p>
          <p className="mt-0.5 text-sm text-muted">
            {install ? "Open it like an app, straight from your Home Screen." : steps[platform]}
          </p>
        </div>
        <button
          type="button"
          aria-label="Not now"
          onClick={dismiss}
          className="-mr-2 -mt-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted hover:bg-border/50"
        >
          <Icon name="x" />
        </button>
      </div>
      {install && (
        <Button onClick={add} fullWidth className="mt-3">
          Add to Home Screen
        </Button>
      )}
    </aside>
  );
}
