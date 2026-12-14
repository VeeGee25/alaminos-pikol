# Google Sheets two-way sync: implementation plan

## 1. Goal

A venue owner connects a Google Sheet to a venue. Reservations made in the app appear in the sheet, and reservations typed into the sheet block those slots in the app. Changes normally show up within seconds, and within a few minutes in the worst case.

## 2. Rules

| Situation | Result |
|---|---|
| App booking made, changed or cancelled | Its sheet row is added or updated |
| Owner adds a valid row | The slot is reserved in the app |
| Owner edits or deletes a sheet-entered row | The reservation is changed or removed |
| Owner edits or deletes an app booking's row | The row is restored. Cancellation happens in the app, so the player is notified |
| A row clashes with a reservation already saved | The row is marked `Conflict` and the owner is notified. The saved one stays |
| A row is unreadable | The row is marked `Error` with the reason. Nothing is saved |
| A closure covers a sheet-entered reservation | The row is marked `Closed`. The reservation is kept |

The database is the master record. The sheet is a second place to view and enter reservations.

## 3. Sheet layout

The app manages one tab, `Reservations`, per venue. Other tabs are never read or written.

| Date | Start | End | Court | Name | Notes | Status | ID (hidden) |
|---|---|---|---|---|---|---|---|

- Owners fill in the first six columns. The app fills in `Status` and `ID`.
- Times are whole hours in Manila time, 1 to 12 hours long. An end at or before the start means the next day.
- `Court` is a dropdown of the venue's court names.
- Read with `UNFORMATTED_VALUE` so dates arrive as serial numbers, not locale-dependent text.
- Write with `valueInputOption=RAW` so a player name beginning with `=` is never run as a formula.

## 4. Design

```
App change   -> trigger marks the venue dirty -> pg_net ----\
Sheet edit   -> Apps Script ping ----------------------------> sync-sheet Edge Function -> reconcile
Every 5 min  -> pg_cron -------------------------------------/
```

All three paths run the same **reconcile** step for one venue:

1. Read the tab.
2. Compare each row with the database and with the last synced copy of that row.
3. Apply sheet changes to the database.
4. Write the database state back to the sheet.
5. Save the new synced copy.

The last synced copy shows which side changed. If both changed, the database wins.

The Apps Script ping carries no reservation data. It only says "check this sheet", so a missed or repeated ping does no harm.

## 5. Database

Stage 1 added `external_reservations` and the overlap guard in `supabase/migrations/20261222000001_external_reservations.sql`. The other tables go in later migrations.

**Tables**

- `sheet_links`: `venue_id` (unique), `spreadsheet_id` (unique), `status` (`verifying`, `active`, `paused`, `error`), verification code, ping token hash, `dirty_at`, `locked_until`, `last_synced_at`, `last_error`.
- `external_reservations`: `id`, `court_id`, `starts_at`, `ends_at`, generated `during`, `name`, `notes`, timestamps. Same whole-hour checks as `bookings`, plus an exclusion constraint on `(court_id, during)`.
- `sheet_rows`: `link_id`, `row_id`, `booking_id` or `external_id`, `synced_values jsonb`.

RLS: the venue owner and admins can read. All writes go through security-definer functions.

**Preventing double bookings**

An exclusion constraint cannot span two tables. Add a `before insert or update` trigger on both `bookings` and `external_reservations` that:

1. Takes `pg_advisory_xact_lock` on the court ID, so two inserts cannot both pass the check.
2. Looks for an overlap in the other table.
3. Raises error code `23P01` (`exclusion_violation`).

`create_booking` and `owner_create_open_play` already turn that code into a friendly message. On `bookings`, only check rows that are becoming live or changing court or time.

**Existing functions to update** (edit the latest definition of each)

| Function | Latest definition | Change |
|---|---|---|
| `get_court_week` | `20261214000001_open_play.sql` | Show external reservations as `booked` |
| `search_available_courts` | `20261211000001_cancellations_closures.sql` | Exclude courts with an overlapping one |
| `booking_check` | `20261211000001_cancellations_closures.sql` | Reject the slot, so quotes match what can be booked |

Also broadcast `slots_changed` from `external_reservations`, as `bookings_broadcast_court` does, so open calendars refresh.

**Marking venues dirty:** triggers on `bookings`, `external_reservations`, `court_closures` and `courts` (renames) set `dirty_at` and call the function through `pg_net`, following `notifications_dispatch`. A failure here must never fail a booking.

## 6. Sync server

Google access lives in the Next.js app (`lib/sheets/`), not a Supabase Edge Function: the connect and import screens call it directly. For stages 3 and 4, add a route handler that the database and cron call. Read "Edge Function" below and in section 4 as that handler.

- Sign in to Google with a service account. Enable only the Sheets API.
- Accept calls from the database and cron (shared secret) and from Apps Script (per-link token).
- Take a lease with `locked_until` so one venue is never reconciled twice at once. If `dirty_at` changed during the run, run again.
- Batch reads and writes. On HTTP 429, leave the venue dirty for the next cron run.
- Keep the reconcile logic in a pure module (rows, database state and synced copy in; actions out) so it can be unit tested.
- Secrets: `GOOGLE_SERVICE_ACCOUNT_KEY` (stage 2), `SHEET_SYNC_SECRET` (stage 3).

**Quota:** check the current Sheets API per-minute limits before launch. All owners share one service account, so the 5-minute check may need to be spread out as venues are added.

## 7. Safety

- **Proving the owner controls the sheet.** Sharing with the service account is not enough, since another owner could paste the same sheet link. The app shows a code, the owner adds a tab with that name, and the link activates only when the server sees it.
- **Mass deletion.** If the tab is missing, the headers changed or many rows disappeared at once, pause the link and notify the owner. Delete nothing.
- **Copied rows.** A repeated `ID` is treated as a new row.
- **Past dates.** After the first import, ignore changes to past rows.
- **Privacy.** Write player names only, with no phone numbers, emails or payment details. Update `app/(public)/privacy/page.tsx`.

## 8. Owner setup

1. Open the venue's settings and choose **Connect Google Sheet**.
2. Share the sheet with the service account email as an editor.
3. Paste the sheet link, then add a tab named with the verification code.
4. That tab becomes the `Reservations` tab.
5. Optional, for faster updates: add the Apps Script and approve it. It needs an **installable** edit trigger, because a simple `onEdit` cannot call external URLs. Google may show an "unverified app" warning.

Without step 5, sheet edits still arrive with the 5-minute check.

## 9. Stages

Each stage can be released on its own.

| Stage | Work | Done when |
|---|---|---|
| 1. Sheet reservations in the database | Table, overlap triggers, updated functions, owner calendar (`lib/owner/calendar.ts`, `OwnerCalendarGrid.tsx`) | A sheet-style reservation blocks booking, search and Open Play |
| 2. Connect and import | `sheet_links`, setup screen, verification, one-time import with preview | An owner's existing reservations show in the calendar |
| 3. App to sheet | `sync-sheet`, service account, dirty triggers, cron | Bookings and cancellations appear in the sheet |
| 4. Sheet to app | Three-way reconcile, `Conflict` and `Error` statuses, owner notifications | All rules in section 2 hold |
| 5. Faster updates | Apps Script ping | Sheet edits appear within seconds |

The import in stage 2 reads rows already copied into the `Reservations` layout. Owners with a grid-style schedule must rearrange it first, or need a separate converter.

New notification types need `alter type public.notification_type add value` in a migration that runs before anything uses them.

## 10. Tests

- `supabase/tests/016_external_reservations.test.sql` (stage 1): overlaps in both directions, availability and search, RLS.
- Two concurrent inserts for one slot, one into each table: exactly one succeeds.
- Vitest for the reconcile module: every row in section 2, copied IDs, sorted rows, mass deletion, overnight times.
- Manual run against a real test sheet: setup, both directions, revoked access.

Before writing Next.js code, read the relevant guide in `node_modules/next/dist/docs/`, as `AGENTS.md` requires.

## 11. To confirm with court owners

1. What does their current sheet look like? This decides whether a converter is needed.
2. Will they enter reservations in the new tab layout?
3. Is one tab per venue right, or do they want one per court or month?
4. Should sheet-entered reservations count in booking statistics? This plan leaves them out.
