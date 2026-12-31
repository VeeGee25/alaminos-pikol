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
  if (!data) return null;
  const upcoming = await supabase
    .from("external_reservations")
    .select("id, court:courts!inner(venue_id)", { count: "exact", head: true })
    .eq("court.venue_id", venueId)
    .gt("ends_at", new Date().toISOString());
  if (upcoming.error) throw upcoming.error;
  return (
    {
      upcoming: upcoming.count ?? 0,
      spreadsheetId: data.spreadsheet_id,
      verified: data.status === "active",
      code: data.verification_code,
      lastSyncedAt: data.last_synced_at,
      lastError: data.last_error,
    }
  );
}
