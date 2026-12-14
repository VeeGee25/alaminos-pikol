-- Google Sheets sync, stage 2 (see google-sheets-sync-plan.md):
--   * sheet_links: the sheet connected to a venue.
--   * sheet_rows: which reservation each imported sheet row became.
--   * import_sheet_rows: saves parsed rows, one result per row.
-- Only the server writes these (service role), after it has read the sheet
-- itself. An owner who could write them could mark a sheet as verified.

create type public.sheet_link_status as enum ('verifying', 'active');

create table public.sheet_links (
  id uuid primary key default gen_random_uuid(),
  venue_id uuid not null unique references public.venues (id) on delete cascade,
  spreadsheet_id text not null check (spreadsheet_id ~ '^[A-Za-z0-9_-]{20,100}$'),
  status public.sheet_link_status not null default 'verifying',
  verification_code text not null,
  last_synced_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- One venue per sheet, counted only once ownership is proven, so nobody can
-- block a sheet by pasting its link first.
create unique index sheet_links_active_sheet_idx on public.sheet_links (spreadsheet_id) where status = 'active';

create trigger sheet_links_set_updated_at
  before update on public.sheet_links
  for each row execute function public.set_updated_at();

create table public.sheet_rows (
  link_id uuid not null references public.sheet_links (id) on delete cascade,
  -- The value kept in the sheet's hidden ID column.
  row_id uuid not null,
  external_id uuid not null unique references public.external_reservations (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (link_id, row_id)
);

alter table public.sheet_links enable row level security;
alter table public.sheet_rows enable row level security;

create policy "sheet_links: venue owner or admin"
  on public.sheet_links for select
  to authenticated
  using (public.owns_venue(venue_id) or (select public.is_admin()));

revoke all on public.sheet_links, public.sheet_rows from anon, authenticated;
grant select on public.sheet_links to authenticated;

/**
 * p_rows: [{"row_id", "court_id", "starts_at", "ends_at", "name", "notes"}].
 * Returns [{"row_id", "result"}], result being 'imported', 'known' (imported
 * before), 'conflict' (the time is taken) or 'invalid'. One bad row doesn't
 * stop the others.
 */
create or replace function public.import_sheet_rows(p_link_id uuid, p_rows jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_venue uuid;
  v_row record;
  v_id uuid;
  v_result text;
  v_out jsonb := '[]';
begin
  -- The lock stops two imports of the same sheet running together.
  select venue_id into v_venue from public.sheet_links where id = p_link_id and status = 'active' for update;
  if not found then
    raise exception 'Connect the sheet first.' using errcode = 'P0001';
  end if;

  for v_row in
    select * from jsonb_to_recordset(p_rows)
      as r(row_id uuid, court_id uuid, starts_at timestamptz, ends_at timestamptz, name text, notes text)
  loop
    if exists (select 1 from public.sheet_rows s where s.link_id = p_link_id and s.row_id = v_row.row_id) then
      v_result := 'known';
    elsif not exists (select 1 from public.courts c where c.id = v_row.court_id and c.venue_id = v_venue) then
      v_result := 'invalid';
    else
      -- The same reservation left by an earlier connection is adopted, not
      -- reported as a clash with itself.
      select er.id into v_id from public.external_reservations er
        where er.court_id = v_row.court_id and er.starts_at = v_row.starts_at and er.ends_at = v_row.ends_at
          and er.name = v_row.name
          and not exists (select 1 from public.sheet_rows s where s.external_id = er.id);
      begin
        if v_id is null then
          insert into public.external_reservations (court_id, starts_at, ends_at, name, notes)
            values (v_row.court_id, v_row.starts_at, v_row.ends_at, v_row.name, v_row.notes)
            returning id into v_id;
        end if;
        insert into public.sheet_rows (link_id, row_id, external_id) values (p_link_id, v_row.row_id, v_id);
        v_result := 'imported';
      exception
        when exclusion_violation then v_result := 'conflict';
        when check_violation or not_null_violation then v_result := 'invalid';
      end;
    end if;
    v_out := v_out || jsonb_build_object('row_id', v_row.row_id, 'result', v_result);
  end loop;

  update public.sheet_links set last_synced_at = now() where id = p_link_id;
  return v_out;
end;
$$;

/** Disconnect a venue's sheet, optionally removing what was imported from it. */
create or replace function public.disconnect_sheet(p_venue_id uuid, p_remove_reservations boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_remove_reservations then
    delete from public.external_reservations er
      using public.sheet_rows s, public.sheet_links l
      where er.id = s.external_id and s.link_id = l.id and l.venue_id = p_venue_id;
  end if;
  delete from public.sheet_links where venue_id = p_venue_id;
end;
$$;

revoke execute on function
  public.import_sheet_rows(uuid, jsonb),
  public.disconnect_sheet(uuid, boolean)
from public, anon, authenticated;

grant execute on function
  public.import_sheet_rows(uuid, jsonb),
  public.disconnect_sheet(uuid, boolean)
to service_role;
