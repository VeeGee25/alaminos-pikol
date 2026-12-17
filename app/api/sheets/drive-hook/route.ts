import { timingSafeEqual } from "node:crypto";
import { after, NextResponse } from "next/server";
import { z } from "zod";
import { createSheetsClient } from "@/lib/sheets/google";
import { syncVenue } from "@/lib/sheets/sync";
import { createAdminClient } from "@/lib/supabase/admin";

export const maxDuration = 60;

const RETRIES = 4;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

function same(a: string, b: string): boolean {
  return a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
}

/** Google Drive calls this when a connected sheet changes. */
export async function POST(request: Request) {
  const channelId = z.guid().safeParse(request.headers.get("x-goog-channel-id"));
  const token = request.headers.get("x-goog-channel-token") ?? "";
  const state = request.headers.get("x-goog-resource-state");
  if (!channelId.success || !token) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const admin = createAdminClient();
  const sheets = createSheetsClient();
  if (!admin || !sheets) return NextResponse.json({ error: "Sheets sync isn't set up" }, { status: 503 });

  const { data: link } = await admin
    .from("sheet_links")
    .select("id, venue_id, spreadsheet_id, watch_token")
    .eq("watch_channel_id", channelId.data)
    .eq("status", "active")
    .maybeSingle();
  if (!link?.watch_token || !same(link.watch_token, token)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  // "sync" is only Google confirming the channel.
  if (state === "sync") return NextResponse.json({ ok: true });

  after(async () => {
    // Busy means a run is going that may have read the sheet before this edit: try again shortly.
    for (let i = 0; i < RETRIES; i++) {
      const outcome = await syncVenue(admin, sheets, link);
      if (outcome.status !== "busy") return;
      await wait(4000);
    }
  });
  return NextResponse.json({ accepted: true }, { status: 202 });
}
