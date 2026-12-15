import "server-only";

import { headers } from "next/headers";
import { SITE_URL } from "@/lib/config";

/** Origin of the current request (so redirects work on localhost and 127.0.0.1 alike). */
export async function requestOrigin(): Promise<string> {
  const h = await headers();
  const origin = h.get("origin");
  if (origin && /^https?:\/\//.test(origin)) return origin;
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? "http";
  return host ? `${proto}://${host}` : SITE_URL;
}
