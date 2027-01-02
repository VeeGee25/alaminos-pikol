import "server-only";

import { BUCKETS } from "@/lib/storage";
import { createClient } from "@/lib/supabase/server";
import { byUrgency, reportKind, type ReportKind } from "./inbox";
import { diagnosticsSchema } from "./schema";

export const REPORTS_PAGE_SIZE = 20;
/** The most the list reads to sort and search; Supabase returns no more in one go. */
export const REPORTS_READ_LIMIT = 1000;

const HEAD = { count: "exact", head: true } as const;

/**
 * One page of open or resolved reports, with short-lived screenshot links.
 * Admins only (RLS). The kind is read from the text, so sorting, filtering and
 * searching happen here, over a light read of the whole list.
 */
export async function getProblemReports({
  resolved,
  kind,
  q,
  page,
}: {
  resolved: boolean;
  kind: ReportKind | null;
  q: string;
  page: number;
}) {
  const supabase = await createClient();
  const list = supabase
    .from("problem_reports")
    .select("id, description, page_path, created_at, resolved_at, reporter:profiles(full_name)")
    .order(resolved ? "resolved_at" : "created_at", { ascending: false })
    .limit(REPORTS_READ_LIMIT);
  const [read, open, done] = await Promise.all([
    resolved ? list.not("resolved_at", "is", null) : list.is("resolved_at", null),
    supabase.from("problem_reports").select("id", HEAD).is("resolved_at", null),
    supabase.from("problem_reports").select("id", HEAD).not("resolved_at", "is", null),
  ]);
  if (read.error || open.error || done.error) throw new Error("Could not load problem reports");

  const needle = q.toLowerCase();
  const matches = read.data.filter(
    (r) =>
      (!kind || reportKind(r) === kind) &&
      (!needle || [r.description, r.page_path, r.reporter?.full_name].some((text) => text?.toLowerCase().includes(needle))),
  );
  if (!resolved) matches.sort(byUrgency);
  const current = Math.min(page, Math.max(1, Math.ceil(matches.length / REPORTS_PAGE_SIZE)));
  const ids = matches.slice((current - 1) * REPORTS_PAGE_SIZE, current * REPORTS_PAGE_SIZE).map((r) => r.id);

  const full = ids.length
    ? await supabase.from("problem_reports").select("*, reporter:profiles(full_name, mobile_number)").in("id", ids)
    : { data: [], error: null };
  if (full.error) throw new Error("Could not load problem reports");
  const byId = new Map(full.data.map((r) => [r.id, r]));
  const rows = ids.flatMap((id) => byId.get(id) ?? []);

  const paths = rows.flatMap((r) => r.screenshot_path ?? []);
  // A failed signing leaves the link out, and the card says so.
  const { data: signed } = paths.length
    ? await supabase.storage.from(BUCKETS.problemScreenshots).createSignedUrls(paths, 600)
    : { data: null };
  const urls = new Map(signed?.map((s) => [s.path, s.signedUrl]));

  return {
    reports: rows.map((r) => ({
      ...r,
      diagnostics: diagnosticsSchema.safeParse(r.diagnostics).data ?? null,
      screenshotUrl: r.screenshot_path ? (urls.get(r.screenshot_path) ?? null) : null,
    })),
    page: current,
    total: matches.length,
    openCount: open.count ?? 0,
    resolvedCount: done.count ?? 0,
    capped: read.data.length >= REPORTS_READ_LIMIT,
  };
}

export type ProblemReport = Awaited<ReturnType<typeof getProblemReports>>["reports"][number];
