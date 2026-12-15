import "server-only";

import { createHash, randomBytes } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";

export const CLAIM_DAYS = 14;

type Service = NonNullable<ReturnType<typeof createAdminClient>>;

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** A new link token for the account; any earlier link stops working. */
export async function issueClaim(service: Service, userId: string): Promise<string | null> {
  const token = randomBytes(32).toString("base64url");
  const { error } = await service.from("owner_claims").upsert({
    user_id: userId,
    token_hash: hashToken(token),
    expires_at: new Date(Date.now() + CLAIM_DAYS * 86_400_000).toISOString(),
  });
  return error ? null : token;
}

/** The account a link opens, or null if the link is unknown, expired or no longer usable. */
export async function findClaim(service: Service, token: string): Promise<{ userId: string; fullName: string } | null> {
  if (!/^[\w-]{43}$/.test(token)) return null;
  const { data: claim } = await service
    .from("owner_claims")
    .select("user_id, expires_at")
    .eq("token_hash", hashToken(token))
    .maybeSingle();
  if (!claim || Date.parse(claim.expires_at) <= Date.now()) return null;
  const { data: profile } = await service
    .from("profiles")
    .select("full_name, role, is_suspended, deleted_at")
    .eq("id", claim.user_id)
    .maybeSingle();
  if (!profile || profile.role !== "owner" || profile.is_suspended || profile.deleted_at) return null;
  return { userId: claim.user_id, fullName: profile.full_name ?? "" };
}
