import "server-only";

import type { SheetLinkView } from "@/components/owner/SheetSync";
import { createClient } from "@/lib/supabase/server";

/** The venue's connected sheet. RLS limits rows to the venue's owner. */
export async function getSheetLink(venueId: string): Promise<SheetLinkView | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("sheet_links")
    .select("spreadsheet_id, status, verification_code, last_synced_at, last_error")
    .eq("venue_id", venueId)
    .maybeSingle();
  if (error) throw error;
  return (
    data && {
      spreadsheetId: data.spreadsheet_id,
      verified: data.status === "active",
      code: data.verification_code,
      lastSyncedAt: data.last_synced_at,
      lastError: data.last_error,
    }
  );
}
