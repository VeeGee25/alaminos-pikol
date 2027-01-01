"use client";

import { useCallback, useEffect, useState } from "react";
import { publicEnv } from "@/lib/env";
import { removePushSubscription, savePushSubscription } from "./actions";

/**
 * Push state for this browser:
 *   unsupported   no service worker / Push API (e.g. iPhone Safari outside the Home Screen app)
 *   unconfigured  the server has no VAPID key
 *   denied        the user blocked notifications for this site
 *   off / on      no subscription / subscribed
 */
export type PushState = "loading" | "unsupported" | "unconfigured" | "denied" | "off" | "on";

const VAPID_KEY = publicEnv.NEXT_PUBLIC_VAPID_PUBLIC_KEY;

function isSupported() {
  return typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

export function isIos() {
  return typeof navigator !== "undefined" && /iPad|iPhone|iPod/.test(navigator.userAgent);
}

function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padded = (base64 + "=".repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(padded);
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

async function registration() {
  const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
  await navigator.serviceWorker.ready;
  return reg;
}

async function save(sub: PushSubscription) {
  const json = sub.toJSON();
  return savePushSubscription({
    endpoint: sub.endpoint,
    p256dh: json.keys?.p256dh ?? "",
    auth: json.keys?.auth ?? "",
    userAgent: navigator.userAgent.slice(0, 300),
  });
}

/** This browser's push subscription, with enable/disable. */
export function usePushSubscription() {
  const [state, setState] = useState<PushState>("loading");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      let next: PushState;
      if (!isSupported()) next = "unsupported";
      else if (!VAPID_KEY) next = "unconfigured";
      else if (Notification.permission === "denied") next = "denied";
      else {
        const reg = await navigator.serviceWorker.getRegistration("/");
        const sub = await reg?.pushManager.getSubscription();
        next = sub && Notification.permission === "granted" ? "on" : "off";
        // Re-save so the subscription belongs to whoever is signed in now.
        if (sub && next === "on") void save(sub);
      }
      if (!cancelled) setState(next);
    })().catch(() => !cancelled && setState("off"));
    return () => {
      cancelled = true;
    };
  }, []);

  const enable = useCallback(async () => {
    if (!VAPID_KEY) return;
    setBusy(true);
    setError(null);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setState(permission === "denied" ? "denied" : "off");
        if (permission === "default") setError("Notifications weren't allowed. Switch this on again and choose Allow.");
        return;
      }
      const reg = await registration();
      const key = urlBase64ToUint8Array(VAPID_KEY);
      let sub = await reg.pushManager.getSubscription();
      if (sub && !sameKey(sub, key)) {
        // Made with an older server key: replace it.
        await sub.unsubscribe();
        sub = null;
      }
      sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
      const result = await save(sub);
      if (result.error) {
        setError(result.error);
        return;
      }
      setState("on");
    } catch {
      setError(
        "Couldn't turn on notifications in this browser. Check that notifications are allowed for this site, or try Chrome, Edge, Firefox or Safari.",
      );
    } finally {
      setBusy(false);
    }
  }, []);

  const disable = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const reg = await navigator.serviceWorker.getRegistration("/");
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        const result = await removePushSubscription(sub.endpoint);
        if (result.error) {
          setError(result.error);
          return;
        }
        await sub.unsubscribe();
      }
      setState("off");
    } catch {
      setError("Couldn't turn off notifications. Please try again.");
    } finally {
      setBusy(false);
    }
  }, []);

  return { state, busy, error, enable, disable };
}

function sameKey(sub: PushSubscription, key: Uint8Array) {
  const current = sub.options.applicationServerKey;
  if (!current) return false;
  const a = new Uint8Array(current);
  return a.length === key.length && a.every((v, i) => v === key[i]);
}

/**
 * Stop push on this browser (on sign-out), so the next person to use it
 * doesn't get the previous account's notifications. Best-effort.
 */
export async function forgetPushOnThisDevice(): Promise<void> {
  try {
    if (!isSupported()) return;
    const reg = await navigator.serviceWorker.getRegistration("/");
    const sub = await reg?.pushManager.getSubscription();
    if (sub) {
      // Unsubscribe even if the server can't be told: the browser stops getting them.
      await removePushSubscription(sub.endpoint).catch(() => {});
      await sub.unsubscribe();
    }
  } catch {
    /* ignore */
  }
}
