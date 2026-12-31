import "server-only";

/**
 * Running one venue's sync: lease it, read the sheet and the database, apply
 * the sheet's changes, write the database's state back, release the lease.
 */
import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import type { SheetsClient } from "./google";
import { planSync, type DbBooking, type DbReservation, type Linked, type Op, type OpResult } from "./reconcile";
import { readReservations, SheetError } from "./setup";

type Admin = SupabaseClient<Database>;

export interface SyncLink {
  id: string;
  venue_id: string;
  spreadsheet_id: string;
}

export type SyncOutcome = { status: "synced" } | { status: "busy" } | { status: "error"; message: string };

const DAY = 86_400_000;
/** Bookings that ended more than a day ago aren't added to the sheet. */
const BOOKING_LOOKBACK = DAY;
const MAX_PASSES = 3;
const WRITE_CHUNK = 200;

function must<T>(result: { data: T | null; error: unknown }): T {
  if (result.error) throw result.error;
  return result.data as T;
}

async function runOnce(admin: Admin, sheets: SheetsClient, link: SyncLink, includePast: boolean): Promise<string | undefined> {
  const now = new Date();
  // The first sync after connecting also writes the venue's past bookings.
  const since = new Date(includePast ? 0 : now.getTime() - BOOKING_LOOKBACK).toISOString();

  const courts = must(await admin.from("courts").select("id, name").eq("venue_id", link.venue_id));
  const courtIds = courts.map((c) => c.id);
  if (courtIds.length === 0) return undefined;

  const [rows, externals, live, closures] = await Promise.all([
    // The linked bookings come along so a cancelled one can still be shown as cancelled.
    admin
      .from("sheet_rows")
      .select("row_id, external_id, booking_id, synced, bookings(id, court_id, booked_by, starts_at, ends_at, status)")
      .eq("link_id", link.id),
    admin.from("external_reservations").select("id, court_id, starts_at, ends_at, name, notes, source").in("court_id", courtIds),
    admin
      .from("bookings")
      .select("id, court_id, booked_by, starts_at, ends_at, status")
      .in("court_id", courtIds)
      .in("status", ["pending", "accepted", "auto_accepted"])
      .gt("ends_at", since),
    admin.from("court_closures").select("court_id, starts_at, ends_at").in("court_id", courtIds).gt("ends_at", since),
  ]);

  type BookingRow = { id: string; court_id: string; booked_by: string; starts_at: string; ends_at: string; status: DbBooking["status"] };
  const sheetRows = must(rows) as unknown as Array<{
    row_id: string;
    external_id: string | null;
    booking_id: string | null;
    synced: { cells?: string[] } | null;
    bookings: BookingRow | null;
  }>;
  const bookingRows = new Map<string, BookingRow>();
  for (const b of must(live)) bookingRows.set(b.id, b as BookingRow);
  for (const r of sheetRows) if (r.bookings) bookingRows.set(r.bookings.id, r.bookings);

  // Only the player's name is written to the sheet.
  const bookerIds = [...new Set([...bookingRows.values()].map((b) => b.booked_by))];
  const names = new Map<string, string>();
  for (let i = 0; i < bookerIds.length; i += 100) {
    const profiles = must(await admin.from("profiles").select("id, full_name").in("id", bookerIds.slice(i, i + 100)));
    for (const p of profiles) names.set(p.id, p.full_name ?? "Player");
  }

  const values = await readReservations(sheets, link.spreadsheet_id);
  const plan = planSync({
    values,
    courts,
    linked: sheetRows.map(
      (r): Linked => ({
        rowId: r.row_id,
        externalId: r.external_id,
        bookingId: r.booking_id,
        synced: Array.isArray(r.synced?.cells) ? r.synced.cells : null,
      }),
    ),
    externals: must(externals).map(
      (e): DbReservation => ({
        id: e.id,
        courtId: e.court_id,
        startsAt: e.starts_at,
        endsAt: e.ends_at,
        name: e.name,
        notes: e.notes,
        walkIn: e.source === "walk_in",
      }),
    ),
    bookings: [...bookingRows.values()].map(
      (b): DbBooking => ({
        id: b.id,
        courtId: b.court_id,
        startsAt: b.starts_at,
        endsAt: b.ends_at,
        name: names.get(b.booked_by) ?? "Player",
        status: b.status,
      }),
    ),
    closures: must(closures).map((c) => ({ courtId: c.court_id, startsAt: c.starts_at, endsAt: c.ends_at })),
    now,
    newId: randomUUID,
  });
  if (plan.abort) throw new SheetError(plan.abort);

  const results = new Map<string, OpResult>();
  if (plan.ops.length > 0) {
    const { data, error } = await admin.rpc("apply_sheet_changes", { p_link_id: link.id, p_ops: plan.ops as unknown as Op[] as never });
    if (error) throw error;
    for (const r of data as Array<{ row_id: string; result: OpResult }>) results.set(r.row_id, r.result);
  }

  // Linked before it is written, so a failed write can't leave a row the app doesn't know.
  for (const w of plan.walkInLinks ?? []) {
    const { error } = await admin.from("sheet_rows").insert({ link_id: link.id, row_id: w.row_id, external_id: w.external_id, synced: w.synced as never });
    if (error) console.error("Walk-in not linked to the sheet", link.id, error);
    else results.set(w.row_id, "ok");
  }

  const writes = plan.finish(results);
  for (let i = 0; i < writes.length; i += WRITE_CHUNK) await sheets.write(link.spreadsheet_id, writes.slice(i, i + WRITE_CHUNK));
  return plan.warning;
}

/** Syncs one venue's sheet. Never throws: the outcome is also saved on the link. */
export async function syncVenue(
  admin: Admin,
  sheets: SheetsClient,
  link: SyncLink,
  options: { includePast?: boolean } = {},
): Promise<SyncOutcome> {
  const claim = async () => {
    const { data, error } = await admin.rpc("claim_sheet_sync", { p_link_id: link.id });
    if (error) throw error;
    return data as string | null;
  };

  try {
    let started = await claim();
    if (!started) return { status: "busy" };
    for (let pass = 1; ; pass++) {
      let error: string | null = null;
      try {
        error = (await runOnce(admin, sheets, link, options.includePast === true && pass === 1)) ?? null;
      } catch (e) {
        if (e instanceof SheetError) error = e.message;
        else {
          console.error("Sheet sync failed", link.id, e);
          error = "The last sync failed. It will try again shortly.";
        }
      }
      const { data: dirty, error: finishError } = await admin.rpc("finish_sheet_sync", {
        p_link_id: link.id,
        p_started: started,
        p_error: error as string,
      });
      if (finishError) throw finishError;
      if (error) return { status: "error", message: error };
      // Something changed while this run was going: go again.
      if (!dirty || pass >= MAX_PASSES) return { status: "synced" };
      started = await claim();
      if (!started) return { status: "synced" };
    }
  } catch (e) {
    console.error("Sheet sync failed", link.id, e);
    return { status: "error", message: "The sync failed. It will try again shortly." };
  }
}
