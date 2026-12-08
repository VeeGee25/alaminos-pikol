/** App-wide constants. Use APP_NAME everywhere the product name appears. */
export const APP_NAME = "Alaminos Pikol";
export const APP_DESCRIPTION =
  "Find and book pickleball courts in Alaminos City, Pangasinan.";

/** All times are stored as timestamptz and displayed in this zone. */
export const TIMEZONE = "Asia/Manila";

/** Map default center: Alaminos City, Pangasinan. */
export const ALAMINOS_CENTER = { lat: 16.1556, lng: 119.9811 } as const;

export const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") ?? "http://localhost:3000";

/** OAuth providers offered on the login page. */
export const OAUTH_PROVIDERS = ["google", "facebook"] as const;
export type OAuthProvider = (typeof OAUTH_PROVIDERS)[number];

/** Browser UI color (PWA/theme-color meta). Mirrors --color-primary. */
export const THEME_COLOR = "#1f6b45";

/** Main navigation, shared by the desktop header and the mobile tab bar. */
export const MAIN_NAV = [
  { href: "/", label: "Home", icon: "home" },
  { href: "/search", label: "Search", icon: "search" },
  { href: "/map", label: "Map", icon: "map" },
  { href: "/open-play", label: "Open Play", icon: "users" },
] as const;

/** Desktop header links (the logo links home). */
export const HEADER_NAV = [
  { href: "/venues", label: "Venues" },
  { href: "/search", label: "Find courts" },
  { href: "/open-play", label: "Open Play" },
  { href: "/map", label: "Map" },
  { href: "/#owners", label: "For court owners" },
] as const;

export const TAGLINE = "Pickleball court booking for Alaminos City, Pangasinan.";
export const COPYRIGHT_YEAR = 2026;
