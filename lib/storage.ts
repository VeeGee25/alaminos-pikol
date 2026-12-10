import { publicEnv } from "@/lib/env";

export const BUCKETS = {
  avatars: "avatars",
  venuePhotos: "venue-photos",
  paymentQr: "payment-qr",
  ownerDocuments: "owner-documents",
  paymentProofs: "payment-proofs",
} as const;

export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const IMAGE_EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

/**
 * Public URL for a venue photo. Paths starting with "/" are static site assets
 * (used by the local seed); everything else lives in the venue-photos bucket.
 */
export function venuePhotoUrl(path: string): string {
  if (path.startsWith("/")) return path;
  return `${publicEnv.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/${BUCKETS.venuePhotos}/${path}`;
}
