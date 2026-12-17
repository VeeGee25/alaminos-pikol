import "server-only";

/**
 * Instant sheet -> app updates. Google Drive calls /api/sheets/drive-hook when a
 * connected sheet is edited; the channel is registered on connect and renewed
 * by the 5-minute sync. Every failure here is quiet: the 5-minute check still works.
 */
import { randomBytes, randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { publicEnv } from "@/lib/env";
import type { Database } from "@/lib/supabase/database.types";
import type { SheetsClient } from "./google";

const HOUR = 3_600_000;
const LIFETIME = 23 * HOUR;
const RENEW_WITHIN = 3 * HOUR;

export const HOOK_PATH = "/api/sheets/drive-hook";

function hookAddress(): string | null {
  const site = publicEnv.NEXT_PUBLIC_SITE_URL;
  // Google only calls https addresses.
  return site?.startsWith("https://") ? `${site.replace(/\/$/, "")}${HOOK_PATH}` : null;
}

interface WatchLink {
  id: string;
  spreadsheet_id: string;
  watch_channel_id: string | null;
  watch_resource_id: string | null;
  watch_expires_at: string | null;
}

/** Registers (or renews) the Drive channel for a link when it's missing or close to expiring. */
export async function ensureWatch(admin: SupabaseClient<Database>, sheets: SheetsClient, link: WatchLink): Promise<void> {
  const address = hookAddress();
  if (!address) return;
  const expires = link.watch_expires_at ? Date.parse(link.watch_expires_at) : 0;
  if (link.watch_channel_id && expires - Date.now() > RENEW_WITHIN) return;

  try {
    const channel = { id: randomUUID(), token: randomBytes(24).toString("hex"), address, expiresAt: Date.now() + LIFETIME };
    const result = await sheets.watch(link.spreadsheet_id, channel);
    await admin
      .from("sheet_links")
      .update({
        watch_channel_id: channel.id,
        watch_token: channel.token,
        watch_resource_id: result.resourceId,
        watch_expires_at: new Date(result.expiresAt).toISOString(),
      })
      .eq("id", link.id);
    // The old channel stops once the new one is in place.
    if (link.watch_channel_id && link.watch_resource_id) {
      await sheets.stopWatch({ id: link.watch_channel_id, resourceId: link.watch_resource_id });
    }
  } catch (e) {
    console.error("Sheet watch failed", link.id, e);
  }
}
