-- A column-level revoke does nothing while the whole table is granted, so
-- grant the owner the columns they can see instead (everything but the watch secrets).
revoke select on public.sheet_links from authenticated;
grant select (id, venue_id, spreadsheet_id, status, verification_code, last_synced_at, last_error, dirty_at, locked_until, created_at, updated_at)
  on public.sheet_links to authenticated;
