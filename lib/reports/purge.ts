import "server-only";

import { BUCKETS } from "@/lib/storage";
import { createAdminClient } from "@/lib/supabase/admin";

export const SCREENSHOT_DAYS = 90;

/**
 * Delete screenshots older than 90 days; the report text stays. Runs when a
 * report arrives and when an admin opens the list, so no cron job is needed.
 * Only call it from those two places: it uses the service role.
 */
export async function purgeOldScreenshots(): Promise<void> {
  const service = createAdminClient();
  if (!service) return;
  const cutoff = new Date(Date.now() - SCREENSHOT_DAYS * 86_400_000).toISOString();
  const { data } = await service
    .from("problem_reports")
    .select("id, screenshot_path")
    .not("screenshot_path", "is", null)
    .lt("created_at", cutoff)
    .limit(100);
  if (!data?.length) return;
  const { error } = await service.storage.from(BUCKETS.problemScreenshots).remove(data.map((r) => r.screenshot_path!));
  if (error) return;
  await service
    .from("problem_reports")
    .update({ screenshot_path: null })
    .in("id", data.map((r) => r.id));
}
