/* Alaminos Pikol service worker: shows web push notifications and opens the
 * app when one is tapped. Push payloads come from the dispatch-notification
 * Edge Function: { title, body, url, tag, type }. */

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : "" };
  }
  const urgent = data.type === "booking_request";
  event.waitUntil(
    self.registration.showNotification(data.title || "Alaminos Pikol", {
      body: data.body || "",
      icon: "/icons/icon-192.png",
      badge: "/icons/badge-96.png",
      tag: data.tag,
      data: { url: data.url || "/notifications" },
      // A booking request needs an answer within 5 minutes: keep it on screen.
      requireInteraction: urgent,
      vibrate: urgent ? [200, 100, 200, 100, 200] : [100, 50, 100],
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  // Always open a page of this origin (only the path of the link is used).
  let path = "/notifications";
  try {
    const u = new URL(event.notification.data && event.notification.data.url, self.location.origin);
    path = u.pathname + u.search;
  } catch {
    /* keep the default */
  }
  const target = new URL(path, self.location.origin).href;

  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const client of windows) {
        if (new URL(client.url).origin === self.location.origin && "focus" in client) {
          await client.focus();
          if ("navigate" in client) await client.navigate(target);
          return;
        }
      }
      await self.clients.openWindow(target);
    })(),
  );
});
