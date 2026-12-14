/* Alaminos Pikol service worker:
 *  - shows web push notifications and opens the app when one is tapped.
 *    Push payloads come from the dispatch-notification Edge Function:
 *    { title, body, url, tag, type }.
 *  - shows an offline page when a page can't load.
 *
 * Only the offline page and its icon are cached. App pages, data and scripts
 * always come from the network, so nothing goes stale and nothing private is
 * kept on the device. Bump CACHE when offline.html or its icon changes. */

const CACHE = "pikol-offline-v2";
const OFFLINE_URL = "/offline.html";
const PRECACHE = [OFFLINE_URL, "/icons/icon-192.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      // cache: "reload" skips the HTTP cache so a new version is really fetched.
      await cache.addAll(PRECACHE.map((url) => new Request(url, { cache: "reload" })));
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k.startsWith("pikol-") && k !== CACHE).map((k) => caches.delete(k)));
      // Start the page request while the worker boots, so pages don't load slower.
      if (self.registration.navigationPreload) await self.registration.navigationPreload.enable();
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.mode === "navigate" && request.method === "GET") {
    event.respondWith(
      (async () => {
        try {
          const preloaded = await event.preloadResponse;
          if (preloaded) return preloaded;
          return await fetch(request);
        } catch {
          const cache = await caches.open(CACHE);
          return (await cache.match(OFFLINE_URL)) || Response.error();
        }
      })(),
    );
    return;
  }
  // The offline page's icon, when the network is gone.
  if (request.method === "GET" && new URL(request.url).pathname === "/icons/icon-192.png") {
    event.respondWith(fetch(request).catch(async () => (await caches.match(request)) || Response.error()));
  }
});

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
