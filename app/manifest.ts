import type { MetadataRoute } from "next";
import { APP_DESCRIPTION, APP_NAME, THEME_COLOR } from "@/lib/config";

/**
 * Web app manifest. Installing the app is what lets iPhones receive push
 * notifications (iOS 16.4+, from the Home Screen). The service worker
 * (public/sw.js, registered on every page) shows public/offline.html when a
 * page can't load.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: APP_NAME,
    short_name: "Pikol",
    description: APP_DESCRIPTION,
    lang: "en-PH",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#faf6ec",
    theme_color: THEME_COLOR,
    categories: ["sports", "lifestyle"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Find a court", short_name: "Search", url: "/search", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "My bookings", short_name: "Bookings", url: "/bookings", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Open Play", url: "/open-play", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Owner dashboard", short_name: "Owner", url: "/owner", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
