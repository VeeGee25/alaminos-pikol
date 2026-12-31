import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

export interface AdminAttention {
  applications: number;
  problems: number;
  brokenSheets: number;
  drafts: number;
}

const HEAD = { count: "exact", head: true } as const;

/** What is waiting on the operator. Read once per request; RLS limits it to admins. */
export const getAdminAttention = cache(async (): Promise<AdminAttention> => {
  const supabase = await createClient();
  const results = await Promise.all([
    supabase.from("owner_applications").select("id", HEAD).eq("status", "pending"),
    supabase.from("problem_reports").select("id", HEAD).is("resolved_at", null),
    supabase.from("sheet_links").select("venue_id", HEAD).not("last_error", "is", null),
    supabase.from("venues").select("id", HEAD).is("deleted_at", null).eq("is_published", false).eq("is_suspended", false),
  ]);
  for (const r of results) if (r.error) throw r.error;
  const [applications, problems, brokenSheets, drafts] = results.map((r) => r.count ?? 0);
  return { applications, problems, brokenSheets, drafts };
});
