-- Google Sheets sync, stages 3 and 4 (see google-sheets-sync-plan.md):
--   * sheet_links gets dirty/lease/error columns; sheet_rows can point at an
--     app booking as well as a sheet-entered reservation, and keeps a copy of
--     the cells as last synced (to tell which side changed).
--   * Triggers mark a venue dirty when its bookings, reservations, closures or
--     court names change, and ping the app through pg_net.
--   * pg_cron pings the app every 5 minutes to pick up sheet edits.
--   * apply_sheet_changes / claim / finish: the functions the sync runner uses.
-- The app is called at the URL in Vault (sheet_sync_url) with the shared secret
-- (sheet_sync_secret). Without a URL nothing is sent and sync only runs when an
-- owner presses "Sync now".

alter table public.sheet_links
  add column dirty_at timestamptz,
  add column locked_until timestamptz,
  add column last_error text;

alter table public.sheet_rows
  alter column external_id drop not null,
  add column booking_id uuid unique references public.bookings (id) on delete cascade,
  add column synced jsonb not null default '{}',
  add constraint sheet_rows_one_target check (num_nonnulls(external_id, booking_id) = 1);

-- ---------------------------------------------------------------------------
-- Marking venues dirty
-- ---------------------------------------------------------------------------

/**
 * Sets dirty_at on the venue's active sheet link and, when it wasn't dirty
 * already, asks the app to sync. Never fails the change that caused it. Changes
 * made by the sync itself set app.sheet_sync and are ignored.
 */
create or replace function public.sheet_mark_dirty()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row jsonb;
  v_venue uuid;
  v_link uuid;
  v_was timestamptz;
  v_url text;
  v_secret text;
begin
  begin
    if current_setting('app.sheet_sync', true) = 'on' then
      return null;
    end if;

    -- NEW doesn't exist on delete and OLD doesn't on insert, so read the row as json.
    v_row := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
    if tg_table_name = 'courts' then
      v_venue := (v_row ->> 'venue_id')::uuid;
    else
      select c.venue_id into v_venue from public.courts c where c.id = (v_row ->> 'court_id')::uuid;
    end if;
    if v_venue is null then
      return null;
    end if;

    select l.id, l.dirty_at into v_link, v_was from public.sheet_links l where l.venue_id = v_venue and l.status = 'active';
    if v_link is null then
      return null;
    end if;
    update public.sheet_links set dirty_at = clock_timestamp() where id = v_link;

    if v_was is null then
      select decrypted_secret into v_url from vault.decrypted_secrets where name = 'sheet_sync_url' limit 1;
      if v_url is not null and v_url <> '' then
        select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'sheet_sync_secret' limit 1;
        perform net.http_post(
          url := v_url,
          body := jsonb_build_object('venue_id', v_venue),
          headers := jsonb_build_object('Content-Type', 'application/json', 'x-sync-secret', coalesce(v_secret, '')),
          timeout_milliseconds := 5000
        );
      end if;
    end if;
  exception when others then
    null;
  end;
  return null;
end;
$$;

create trigger bookings_sheet_dirty
  after insert or delete or update of status, court_id, starts_at, ends_at on public.bookings
  for each row execute function public.sheet_mark_dirty();

create trigger external_reservations_sheet_dirty
  after insert or update or delete on public.external_reservations
  for each row execute function public.sheet_mark_dirty();

create trigger court_closures_sheet_dirty
  after insert or update or delete on public.court_closures
  for each row execute function public.sheet_mark_dirty();

create trigger courts_sheet_dirty
  after update of name or delete on public.courts
  for each row execute function public.sheet_mark_dirty();

/** Every 5 minutes: ask the app to check every connected sheet. */
create or replace function public.sheet_sync_tick()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text;
  v_secret text;
begin
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'sheet_sync_url' limit 1;
  if v_url is null or v_url = '' then
    return;
  end if;
  if not exists (select 1 from public.sheet_links where status = 'active') then
    return;
  end if;
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'sheet_sync_secret' limit 1;
  perform net.http_post(
    url := v_url,
    body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-sync-secret', coalesce(v_secret, '')),
    timeout_milliseconds := 5000
  );
exception when others then
  null;
end;
$$;

select cron.schedule('sheet-sync', '*/5 * * * *', $$select public.sheet_sync_tick()$$);

-- ---------------------------------------------------------------------------
-- The sync runner's functions (service role only)
-- ---------------------------------------------------------------------------

/** Takes the venue's 3-minute lease. Returns the start time, or null when another run holds it. */
create or replace function public.claim_sheet_sync(p_link_id uuid)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_started timestamptz := clock_timestamp();
  v_id uuid;
begin
  update public.sheet_links
    set locked_until = v_started + interval '3 minutes'
    where id = p_link_id and status = 'active' and (locked_until is null or locked_until < v_started)
    returning id into v_id;
  return case when v_id is null then null else v_started end;
end;
$$;

/**
 * Releases the lease. A change that arrived during the run (dirty_at after
 * p_started) leaves the link dirty; the caller runs again.
 */
create or replace function public.finish_sheet_sync(p_link_id uuid, p_started timestamptz, p_error text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dirty timestamptz;
begin
  update public.sheet_links
    set locked_until = null,
        last_error = p_error,
        last_synced_at = case when p_error is null then clock_timestamp() else last_synced_at end,
        -- A failed run stays dirty, so the next check retries it.
        dirty_at = case when p_error is null and dirty_at is not null and dirty_at <= p_started then null else dirty_at end
    where id = p_link_id
    returning dirty_at into v_dirty;
  return v_dirty is not null;
end;
$$;

/**
 * p_ops: [{"op", "row_id", ...}] where op is
 *   create  court_id, starts_at, ends_at, name, notes, synced: a new sheet row
 *   update  same fields: the sheet row was edited
 *   delete  the sheet row was removed
 *   link    booking_id, synced: a booking now has a sheet row
 *   touch   synced: remember the cells as they are now
 * Returns [{"row_id", "result"}], result being 'ok', 'conflict' (the time is
 * taken) or 'invalid'. One bad op doesn't stop the others.
 */
create or replace function public.apply_sheet_changes(p_link_id uuid, p_ops jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_venue uuid;
  v_op record;
  v_id uuid;
  v_result text;
  v_out jsonb := '[]';
begin
  perform set_config('app.sheet_sync', 'on', true);
  -- The lock keeps this apart from an import or a disconnect.
  select venue_id into v_venue from public.sheet_links where id = p_link_id and status = 'active' for update;
  if not found then
    raise exception 'Connect the sheet first.' using errcode = 'P0001';
  end if;

  for v_op in
    select * from jsonb_to_recordset(p_ops)
      as o(op text, row_id uuid, booking_id uuid, court_id uuid, starts_at timestamptz, ends_at timestamptz,
           name text, notes text, synced jsonb)
  loop
    v_result := 'ok';
    v_id := null;
    begin
      if v_op.op = 'create' then
        if not exists (select 1 from public.courts c where c.id = v_op.court_id and c.venue_id = v_venue) then
          v_result := 'invalid';
        else
          select er.id into v_id from public.external_reservations er
            where er.court_id = v_op.court_id and er.starts_at = v_op.starts_at and er.ends_at = v_op.ends_at
              and er.name = v_op.name
              and not exists (select 1 from public.sheet_rows s where s.external_id = er.id);
          if v_id is null then
            insert into public.external_reservations (court_id, starts_at, ends_at, name, notes)
              values (v_op.court_id, v_op.starts_at, v_op.ends_at, v_op.name, v_op.notes)
              returning id into v_id;
          end if;
          insert into public.sheet_rows (link_id, row_id, external_id, synced)
            values (p_link_id, v_op.row_id, v_id, coalesce(v_op.synced, '{}'));
        end if;

      elsif v_op.op = 'update' then
        select s.external_id into v_id from public.sheet_rows s
          where s.link_id = p_link_id and s.row_id = v_op.row_id and s.external_id is not null;
        if v_id is null or not exists (select 1 from public.courts c where c.id = v_op.court_id and c.venue_id = v_venue) then
          v_result := 'invalid';
        else
          update public.external_reservations
            set court_id = v_op.court_id, starts_at = v_op.starts_at, ends_at = v_op.ends_at,
                name = v_op.name, notes = v_op.notes
            where id = v_id;
          update public.sheet_rows set synced = coalesce(v_op.synced, '{}')
            where link_id = p_link_id and row_id = v_op.row_id;
        end if;

      elsif v_op.op = 'delete' then
        -- The sheet_rows entry goes with it.
        delete from public.external_reservations er
          using public.sheet_rows s
          where s.link_id = p_link_id and s.row_id = v_op.row_id and er.id = s.external_id;

      elsif v_op.op = 'link' then
        if not exists (
          select 1 from public.bookings b join public.courts c on c.id = b.court_id
          where b.id = v_op.booking_id and c.venue_id = v_venue
        ) then
          v_result := 'invalid';
        else
          insert into public.sheet_rows (link_id, row_id, booking_id, synced)
            values (p_link_id, v_op.row_id, v_op.booking_id, coalesce(v_op.synced, '{}'));
        end if;

      elsif v_op.op = 'touch' then
        update public.sheet_rows set synced = coalesce(v_op.synced, '{}')
          where link_id = p_link_id and row_id = v_op.row_id;

      else
        v_result := 'invalid';
      end if;
    exception
      when exclusion_violation then v_result := 'conflict';
      when check_violation or not_null_violation or unique_violation or foreign_key_violation then v_result := 'invalid';
    end;
    v_out := v_out || jsonb_build_object('row_id', v_op.row_id, 'result', v_result);
  end loop;

  return v_out;
end;
$$;

revoke execute on function
  public.sheet_mark_dirty(),
  public.sheet_sync_tick(),
  public.claim_sheet_sync(uuid),
  public.finish_sheet_sync(uuid, timestamptz, text),
  public.apply_sheet_changes(uuid, jsonb)
from public, anon, authenticated;

grant execute on function
  public.claim_sheet_sync(uuid),
  public.finish_sheet_sync(uuid, timestamptz, text),
  public.apply_sheet_changes(uuid, jsonb)
to service_role;
