"use server";

import { createHmac } from "node:crypto";
import { headers } from "next/headers";
import { after } from "next/server";
import { getSessionProfile } from "@/lib/auth/guards";
import { BUCKETS } from "@/lib/storage";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Database, Json } from "@/lib/supabase/database.types";
import { purgeOldScreenshots } from "./purge";
import { cleanPath, cleanText } from "./sanitize";
import { diagnosticsSchema, MAX_SCREENSHOT_BYTES, reportSchema, type Diagnostics } from "./schema";

export interface ReportState {
  sent?: boolean;
  error?: string;
  /** Sent, but without the screenshot. */
  warning?: string;
}

const FAILED = "Couldn't send your report. Please try again.";
const EXTENSIONS: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

function str(fd: FormData, key: string): string {
  const v = fd.get(key);
  return typeof v === "string" ? v : "";
}

function parseDiagnostics(raw: string): Diagnostics | null {
  if (!raw || raw.length > 16_000) return null;
  try {
    const parsed = diagnosticsSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) return null;
    return { ...parsed.data, errors: parsed.data.errors.map((e) => ({ at: e.at, message: cleanText(e.message) })) };
  } catch {
    return null;
  }
}

/** Anyone may report, signed in or not. The database limits how often. */
export async function submitProblemReport(fd: FormData): Promise<ReportState> {
  // A field people never see; bots fill it in.
  if (str(fd, "website")) return { sent: true };

  const parsed = reportSchema.safeParse({ description: str(fd, "description"), page: str(fd, "page") });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const service = createAdminClient();
  if (!service) return { error: "Reporting isn't set up yet. Please email us instead." };

  const session = await getSessionProfile();
  const requestHeaders = await headers();
  const address = requestHeaders.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
  const senderHash = createHmac("sha256", process.env.SUPABASE_SERVICE_ROLE_KEY!).update(address).digest("hex");
  const diagnostics = parseDiagnostics(str(fd, "diagnostics"));

  // A question carries the address to answer, at the top where an admin sees it.
  const contact = str(fd, "contact").trim().slice(0, 120);
  const description = contact
    ? `Question. Reply to: ${contact}\n\n${parsed.data.description}`.slice(0, 2000)
    : parsed.data.description;

  const args: Database["public"]["Functions"]["submit_problem_report"]["Args"] = {
    p_sender_hash: senderHash,
    p_description: description,
    p_page_path: cleanPath(parsed.data.page),
    p_user_id: session?.userId,
    p_diagnostics: (diagnostics as Json) ?? undefined,
    p_app_version: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 40),
  };
  const { data: id, error } = await service.rpc("submit_problem_report", args);
  if (error) {
    if (error.code === "P0001") return { error: error.message };
    console.error("submitProblemReport failed", { code: error.code, message: error.message });
    return { error: FAILED };
  }

  after(purgeOldScreenshots);

  const file = fd.get("screenshot");
  if (!(file instanceof File) || file.size === 0) return { sent: true };

  const missed = { sent: true, warning: "Your report was sent, but the screenshot couldn't be attached." };
  const extension = EXTENSIONS[file.type];
  if (!extension || file.size > MAX_SCREENSHOT_BYTES) return missed;
  const path = `${id}.${extension}`;
  const { error: uploadError } = await service.storage
    .from(BUCKETS.problemScreenshots)
    .upload(path, file, { contentType: file.type });
  if (uploadError) {
    console.error("submitProblemReport: upload failed", { message: uploadError.message });
    return missed;
  }
  const { error: saveError } = await service.from("problem_reports").update({ screenshot_path: path }).eq("id", id);
  if (saveError) {
    await service.storage.from(BUCKETS.problemScreenshots).remove([path]);
    return missed;
  }
  return { sent: true };
}
