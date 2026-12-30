import { publicEnv } from "@/lib/env";

export const BUCKETS = {
  avatars: "avatars",
  venuePhotos: "venue-photos",
  paymentQr: "payment-qr",
  ownerDocuments: "owner-documents",
  paymentProofs: "payment-proofs",
  problemScreenshots: "problem-screenshots",
} as const;

/**
 * Public URL for a venue photo. Paths starting with "/" are static site assets
 * (used by the local seed); everything else lives in the venue-photos bucket.
 */
export function venuePhotoUrl(path: string): string {
  if (path.startsWith("/")) return path;
  return `${publicEnv.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/${BUCKETS.venuePhotos}/${path}`;
}
