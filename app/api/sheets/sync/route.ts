import { timingSafeEqual } from "node:crypto";
import { after, NextResponse } from "next/server";
import { z } from "zod";
import { serverEnv } from "@/lib/env";
import { createSheetsClient } from "@/lib/sheets/google";
import { syncVenue } from "@/lib/sheets/sync";
import { ensureWatch } from "@/lib/sheets/watch";
import { createAdminClient } from "@/lib/supabase/admin";

/** Room for a few dozen venues in one run. */
export const maxDuration = 60;

const MAX_VENUES_PER_RUN = 40;
const BUDGET_MS = 50_000;

function authorized(request: Request): boolean {
  const secret = serverEnv().SHEET_SYNC_SECRET;
  const given = request.headers.get("x-sync-secret") ?? "";
  if (!secret || given.length !== secret.length) return false;
  return timingSafeEqual(Buffer.from(given), Buffer.from(secret));
}

/**
 * Called by the database when a venue's bookings change ({"venue_id"}) and by
 * pg_cron every 5 minutes ({}, every connected venue). Replies at once and
 * syncs after, since the caller only waits a few seconds.
 */
export async function POST(request: Request) {
  if (!authorized(request)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = z
    .object({ venue_id: z.guid().optional() })
    .safeParse(await request.json().catch(() => ({})));
  if (!body.success) return NextResponse.json({ error: "Bad request" }, { status: 400 });

  const admin = createAdminClient();
  const sheets = createSheetsClient();
  if (!admin || !sheets) return NextResponse.json({ error: "Sheets sync isn't set up" }, { status: 503 });

  after(async () => {
    let query = admin.from("sheet_links").select("id, venue_id, spreadsheet_id, watch_channel_id, watch_resource_id, watch_expires_at").eq("status", "active");
    if (body.data.venue_id) query = query.eq("venue_id", body.data.venue_id);
    // The longest-waiting first, so a large number of venues all get a turn.
    const { data: links, error } = await query
      .order("last_synced_at", { ascending: true, nullsFirst: true })
      .limit(MAX_VENUES_PER_RUN);
    if (error) return console.error("Sheet sync: listing links failed", error);

    const deadline = Date.now() + BUDGET_MS;
    for (const link of links) {
      if (Date.now() > deadline) break;
      await ensureWatch(admin, sheets, link);
      await syncVenue(admin, sheets, link);
    }
  });
  return NextResponse.json({ accepted: true }, { status: 202 });
}
