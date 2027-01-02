import type { NextConfig } from "next";

// Venue photos are uploaded at full size; next/image serves them resized, as WebP.
const storage = process.env.NEXT_PUBLIC_SUPABASE_URL ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL) : null;

const nextConfig: NextConfig = {
  images: {
    remotePatterns: storage ? [new URL("/storage/v1/object/public/venue-photos/**", storage)] : [],
    // The local Supabase stack is on a private address.
    dangerouslyAllowLocalIP: storage?.hostname === "127.0.0.1" || storage?.hostname === "localhost",
    // Every upload gets a new file name, so a resized copy never goes stale.
    minimumCacheTTL: 60 * 60 * 24 * 31,
  },
  /* config options here */
  // Dev only: let phones on the local network load dev JS (hydration) via this PC's LAN IP.
  allowedDevOrigins: ["192.168.100.234"],
  cacheComponents: true,
  // Inline the (small, Tailwind) CSS so it no longer blocks first render.
  experimental: { inlineCss: true },
  async headers() {
    return [
      {
        // Baseline hardening for every response (Vercel adds HSTS itself).
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self), payment=()" },
        ],
      },
      {
        // The push service worker must never be served stale.
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Security-Policy", value: "default-src 'self'; script-src 'self'" },
        ],
      },
    ];
  },
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
