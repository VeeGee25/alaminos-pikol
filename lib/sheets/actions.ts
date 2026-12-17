"use server";

import { randomBytes, randomUUID } from "node:crypto";
import { refresh } from "next/cache";
import { z } from "zod";
import type { FormState } from "@/lib/auth/actions";
import { requireRole } from "@/lib/auth/guards";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { formatManila } from "@/lib/time";
import { convertSheet, rowKey, templateCells } from "./convert";
import { createSheetsClient } from "./google";
import { importSheet } from "./import";
import { syncVenue } from "./sync";
import { ensureWatch } from "./watch";
import { MAX_ROWS, parseRows, previewRows, spreadsheetIdFrom, TAB_NAME, type Taken } from "./parse";
import { createReservationsTab, readReservations, SheetError, verifyAndPrepare } from "./setup";

export interface SheetPreview {
  counts: { new: number; imported: number; conflict: number; error: number };
  /** Rows that need a look, in sheet order (the first 50). */
  problems: Array<{ rowNumber: number; message: string }>;
}

export interface SheetFormState extends FormState {
  preview?: SheetPreview;
}

const UNAVAILABLE = "Google Sheets isn't set up on this site yet.";
const FAILED = "Something went wrong. Please try again.";

function problem(error: unknown): SheetFormState {
  if (error instanceof SheetError) return { error: error.message };
  console.error(error);
  return { error: FAILED };
}

/** The signed-in owner's venue and its courts, plus the clients every step needs. */
async function context(fd: FormData) {
  const venueId = z.guid().safeParse(fd.get("venue_id"));
  if (!venueId.success) return { error: "Venue not found." } as const;
  const { userId, profile } = await requireRole("owner", `/owner/venues/${venueId.data}`);

  // Admins set sheets up for owners; everyone else only for their own venue.
  const supabase = await createClient();
  let query = supabase.from("venues").select("id, courts(id, name)").eq("id", venueId.data).is("deleted_at", null);
  if (profile.role !== "admin") query = query.eq("owner_id", userId);
  const { data: venue } = await query.maybeSingle();
  if (!venue) return { error: "Venue not found." } as const;

  // The service role bypasses RLS: everything below is limited to this venue.
  const admin = createAdminClient();
  const sheets = createSheetsClient();
  if (!admin || !sheets) return { error: UNAVAILABLE } as const;

  const { data: link, error } = await admin.from("sheet_links").select("*").eq("venue_id", venue.id).maybeSingle();
  if (error) {
    console.error(error);
    return { error: FAILED } as const;
  }
  return { venue, supabase, admin, sheets, link } as const;
}

export async function connectSheet(_prev: SheetFormState, fd: FormData): Promise<SheetFormState> {
  const ctx = await context(fd);
  if ("error" in ctx) return { error: ctx.error };
  const { venue, admin, sheets, link } = ctx;
  if (link?.status === "active") return { error: "A sheet is already connected. Disconnect it first." };
  // A link left half-finished by the old verify step is replaced.
  if (link) await admin.from("sheet_links").delete().eq("id", link.id);
  if (venue.courts.length === 0) return { error: "Add a court first." };
  const spreadsheetId = spreadsheetIdFrom(String(fd.get("sheet_url") ?? ""));
  if (!spreadsheetId) return { error: "Paste the full link, starting with https://docs.google.com/spreadsheets/." };

  // Sharing the sheet with the service account is the owner's consent: set the tab up straight away.
  try {
    await createReservationsTab(sheets, spreadsheetId, venue.courts.map((c) => c.name));
  } catch (e) {
    return problem(e);
  }
  const { error } = await admin.from("sheet_links").insert({
    venue_id: venue.id,
    spreadsheet_id: spreadsheetId,
    status: "active",
    verification_code: `PIKOL-${randomBytes(3).toString("hex").toUpperCase()}`,
  });
  if (error?.code === "23505") return { error: "That sheet is already connected to another venue." };
  if (error) return problem(error);
  // First sync, so bookings already in the app show up in the sheet straight away.
  const { data: created } = await admin.from("sheet_links").select("id, venue_id, spreadsheet_id, watch_channel_id, watch_resource_id, watch_expires_at").eq("venue_id", venue.id).maybeSingle();
  if (created) await ensureWatch(admin, sheets, created);
  if (created) await syncVenue(admin, sheets, created, { includePast: true });
  refresh();
  return {};
}

export async function verifySheet(_prev: SheetFormState, fd: FormData): Promise<SheetFormState> {
  const ctx = await context(fd);
  if ("error" in ctx) return { error: ctx.error };
  const { venue, admin, sheets, link } = ctx;
  if (!link) return { error: "Connect a sheet first." };

  try {
    await verifyAndPrepare(sheets, link.spreadsheet_id, link.verification_code, venue.courts.map((c) => c.name));
  } catch (e) {
    return problem(e);
  }
  const { error } = await admin.from("sheet_links").update({ status: "active" }).eq("id", link.id);
  if (error?.code === "23505") return { error: "That sheet is already connected to another venue." };
  if (error) return problem(error);
  refresh();
  return {};
}

export async function previewImport(_prev: SheetFormState, fd: FormData): Promise<SheetFormState> {
  const ctx = await context(fd);
  if ("error" in ctx) return { error: ctx.error };
  const { venue, supabase, admin, sheets, link } = ctx;
  if (link?.status !== "active") return { error: "Connect a sheet first." };

  try {
    const { rows, errors } = parseRows(await readReservations(sheets, link.spreadsheet_id), venue.courts);
    const taken: Taken[] = [];
    let knownIds = new Set<string>();
    if (rows.length > 0) {
      const courtIds = venue.courts.map((c) => c.id);
      const from = rows.reduce((a, r) => (r.startsAt < a ? r.startsAt : a), rows[0].startsAt);
      const to = rows.reduce((a, r) => (r.endsAt > a ? r.endsAt : a), rows[0].endsAt);
      // A long history can pass the API's row cap, so this is a preview only;
      // the import itself is checked row by row in the database.
      const [bookings, external, known] = await Promise.all([
        supabase
          .from("bookings")
          .select("court_id, starts_at, ends_at")
          .in("court_id", courtIds)
          .in("status", ["pending", "accepted", "auto_accepted"])
          .lt("starts_at", to)
          .gt("ends_at", from),
        supabase
          .from("external_reservations")
          .select("court_id, starts_at, ends_at, name")
          .in("court_id", courtIds)
          .lt("starts_at", to)
          .gt("ends_at", from),
        admin.from("sheet_rows").select("row_id").eq("link_id", link.id),
      ]);
      const failed = bookings.error ?? external.error ?? known.error;
      if (failed) throw failed;
      for (const b of bookings.data ?? []) {
        taken.push({ courtId: b.court_id, startsAt: b.starts_at, endsAt: b.ends_at, name: null, isExternal: false });
      }
      for (const r of external.data ?? []) {
        taken.push({ courtId: r.court_id, startsAt: r.starts_at, endsAt: r.ends_at, name: r.name, isExternal: true });
      }
      knownIds = new Set((known.data ?? []).map((k) => k.row_id));
    }

    const checked = previewRows(rows, knownIds, taken);
    const count = (state: string) => checked.filter((r) => r.state === state).length;
    const problems = [
      ...errors.map((e) => ({ rowNumber: e.rowNumber, message: e.error })),
      ...checked
        .filter((r) => r.state === "conflict")
        .map((r) => ({
          rowNumber: r.rowNumber,
          message: `${r.name}: ${r.courtName} is already taken on ${formatManila(r.startsAt, "MMM d, h a")}.`,
        })),
    ].sort((a, b) => a.rowNumber - b.rowNumber);

    return {
      preview: {
        counts: { new: count("new"), imported: count("imported"), conflict: count("conflict"), error: errors.length },
        problems: problems.slice(0, 50),
      },
    };
  } catch (e) {
    return problem(e);
  }
}

export async function runImport(_prev: SheetFormState, fd: FormData): Promise<SheetFormState> {
  const ctx = await context(fd);
  if ("error" in ctx) return { error: ctx.error };
  const { venue, admin, sheets, link } = ctx;
  if (link?.status !== "active") return { error: "Connect a sheet first." };

  try {
    const summary = await importSheet(
      sheets,
      link.spreadsheet_id,
      venue.courts,
      async (rows) => {
        const { data, error } = await admin.rpc("import_sheet_rows", {
          p_link_id: link.id,
          p_rows: rows.map((r) => ({ ...r })),
        });
        if (error) throw error;
        return data as Array<{ row_id: string; result: "imported" | "known" | "conflict" | "invalid" }>;
      },
      randomUUID,
    );
    refresh();
    const skipped = summary.conflicts + summary.errors;
    return {
      message: `Imported ${summary.imported} ${summary.imported === 1 ? "reservation" : "reservations"}.${
        skipped ? ` ${skipped} ${skipped === 1 ? "row was" : "rows were"} skipped; see the Status column in your sheet.` : ""
      }`,
    };
  } catch (e) {
    return problem(e);
  }
}

export async function syncNow(_prev: SheetFormState, fd: FormData): Promise<SheetFormState> {
  const ctx = await context(fd);
  if ("error" in ctx) return { error: ctx.error };
  const { admin, sheets, link } = ctx;
  if (link?.status !== "active") return { error: "Connect a sheet first." };

  const outcome = await syncVenue(admin, sheets, link);
  refresh();
  if (outcome.status === "busy") return { message: "A sync is already running. Give it a moment." };
  if (outcome.status === "error") return { error: outcome.message };
  return { message: "Synced." };
}

/** Reads the owner's other tabs, whatever their layout, and adds the bookings to the Reservations tab. */
export async function convertSchedule(_prev: SheetFormState, fd: FormData): Promise<SheetFormState> {
  const ctx = await context(fd);
  if ("error" in ctx) return { error: ctx.error };
  const { venue, admin, sheets, link } = ctx;
  if (link?.status !== "active") return { error: "Connect a sheet first." };

  try {
    const result = await convertSheet(sheets, link.spreadsheet_id, venue.courts.map((c) => c.name));
    const converted = result.rows;
    const values = await readReservations(sheets, link.spreadsheet_id);
    // Pressing the button twice must not add the same bookings twice.
    const have = new Set(
      parseRows(values, venue.courts).rows.map((r) =>
        rowKey(formatManila(r.startsAt, "yyyy-MM-dd"), Number(formatManila(r.startsAt, "H")), Number(formatManila(r.endsAt, "H")), venue.courts.find((c) => c.id === r.courtId)?.name ?? ""),
      ),
    );
    const fresh = converted.filter((r) => !have.has(rowKey(r.date, r.start_hour, r.end_hour, r.court)));
    if (fresh.length === 0) {
      return { message: converted.length === 0 ? "We found no bookings to add in the other tabs." : "Everything found is already in the Reservations tab." };
    }
    if (values.length - 1 + fresh.length > MAX_ROWS) {
      return { error: `That would pass the ${MAX_ROWS}-row limit of the Reservations tab.` };
    }
    const first = values.length + 1;
    const cells = fresh.map(templateCells);
    for (let i = 0; i < cells.length; i += 500) {
      const part = cells.slice(i, i + 500);
      await sheets.write(link.spreadsheet_id, [{ range: `'${TAB_NAME}'!A${first + i}:F${first + i + part.length - 1}`, values: part }]);
    }
    await syncVenue(admin, sheets, link);
    refresh();
    const left = result.skipped.length > 0 ? ` Some rows couldn't be read, for example: ${result.skipped.slice(0, 3).join("; ")}.` : "";
    return { message: `Added ${fresh.length} bookings from your other tabs and imported them. Check the Status column for any that clash.${left}` };
  } catch (e) {
    return problem(e);
  }
}

export async function disconnectSheet(_prev: SheetFormState, fd: FormData): Promise<SheetFormState> {
  const ctx = await context(fd);
  if ("error" in ctx) return { error: ctx.error };
  const { data: watched } = await ctx.admin
    .from("sheet_links")
    .select("watch_channel_id, watch_resource_id")
    .eq("venue_id", ctx.venue.id)
    .maybeSingle();
  if (watched?.watch_channel_id && watched.watch_resource_id) {
    await ctx.sheets.stopWatch({ id: watched.watch_channel_id, resourceId: watched.watch_resource_id });
  }
  const { error } = await ctx.admin.rpc("disconnect_sheet", {
    p_venue_id: ctx.venue.id,
    p_remove_reservations: fd.get("remove") === "on",
  });
  if (error) return problem(error);
  refresh();
  return {};
}
