import "server-only";

import { BUCKETS } from "@/lib/storage";
import { createClient } from "@/lib/supabase/server";
import { diagnosticsSchema } from "./schema";

/** The newest 100 open or resolved reports, with short-lived screenshot links. Admins only (RLS). */
export async function getProblemReports(resolved: boolean) {
  const supabase = await createClient();
  const query = supabase
    .from("problem_reports")
    .select("*, reporter:profiles(full_name)")
    .order("created_at", { ascending: false })
    .limit(100);
  const { data, error } = await (resolved ? query.not("resolved_at", "is", null) : query.is("resolved_at", null));
  if (error) throw new Error("Could not load problem reports");

  const paths = data.flatMap((r) => r.screenshot_path ?? []);
  const { data: signed } = paths.length
    ? await supabase.storage.from(BUCKETS.problemScreenshots).createSignedUrls(paths, 600)
    : { data: null };
  const urls = new Map(signed?.map((s) => [s.path, s.signedUrl]));

  return data.map((r) => ({
    ...r,
    diagnostics: diagnosticsSchema.safeParse(r.diagnostics).data ?? null,
    screenshotUrl: r.screenshot_path ? (urls.get(r.screenshot_path) ?? null) : null,
  }));
}
