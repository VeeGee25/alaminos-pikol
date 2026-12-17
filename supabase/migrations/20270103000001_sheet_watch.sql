-- Instant sheet -> app updates: the app asks Google Drive to call it whenever a
-- connected sheet is edited. A Drive channel lasts at most a day or so, so the
-- 5-minute sync renews it. The 5-minute check stays as the safety net.

alter table public.sheet_links
  add column watch_channel_id uuid,
  add column watch_token text,
  add column watch_resource_id text,
  add column watch_expires_at timestamptz;

create index sheet_links_watch_channel_idx on public.sheet_links (watch_channel_id) where watch_channel_id is not null;

-- Only the server needs these; keep them out of the owner's reach.
revoke select (watch_channel_id, watch_token, watch_resource_id, watch_expires_at) on public.sheet_links from authenticated;
