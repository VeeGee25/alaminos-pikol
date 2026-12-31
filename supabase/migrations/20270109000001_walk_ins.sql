-- Walk-ins: the owner reserves a slot from their calendar for someone who came
-- or called. Like a sheet reservation it has no player account, so it lives in
-- external_reservations, tagged so the app (not the sheet) is its master.

alter table public.external_reservations
  add column source text not null default 'sheet' check (source in ('sheet', 'walk_in'));

/** Reserve open hours, from the current hour on. Returns the new id. */
create or replace function public.owner_add_walk_in(
  p_court_id uuid,
  p_starts_at timestamptz,
  p_hours integer,
  p_name text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := coalesce(nullif(regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g'), ''), 'Walk-in');
  v_ends_at timestamptz;
  v_id uuid;
begin
  if auth.uid() is null or not (public.owns_court(p_court_id) or public.is_admin()) then
    raise exception 'Only the venue owner can add a walk-in.' using errcode = '42501';
  end if;
  if char_length(v_name) > 40 then
    raise exception 'Keep the name under 40 characters.' using errcode = 'P0001';
  end if;
  if p_hours is null or p_hours < 1 or p_hours > 12 then
    raise exception 'Pick between 1 and 12 hours.' using errcode = 'P0001';
  end if;
  if p_starts_at is null or extract(epoch from p_starts_at)::bigint % 3600 <> 0 then
    raise exception 'Bookings start on the hour.' using errcode = 'P0001';
  end if;
  if p_starts_at < date_trunc('hour', now()) or p_starts_at > now() + interval '1 year' then
    raise exception 'Pick this hour or a later one, within a year.' using errcode = 'P0001';
  end if;
  v_ends_at := p_starts_at + make_interval(hours => p_hours);

  if exists (select 1 from public.court_slot_rates(p_court_id, p_starts_at, p_hours) s where not s.is_open) then
    raise exception 'Part of that time is outside the court''s opening hours.' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.court_closures cl
    where cl.court_id = p_court_id and cl.during && tstzrange(p_starts_at, v_ends_at, '[)')
  ) then
    raise exception 'The court is closed for part of that time.' using errcode = 'P0001';
  end if;

  begin
    insert into public.external_reservations (court_id, starts_at, ends_at, name, source)
      values (p_court_id, p_starts_at, v_ends_at, v_name, 'walk_in')
      returning id into v_id;
  exception when exclusion_violation then
    raise exception 'Part of that time is already taken.' using errcode = 'P0001';
  end;
  return v_id;
end;
$$;

revoke execute on function public.owner_add_walk_in(uuid, timestamptz, integer, text) from public, anon;
grant execute on function public.owner_add_walk_in(uuid, timestamptz, integer, text) to authenticated;

/** Undo a walk-in. Sheet reservations are removed in the sheet, not here. */
create or replace function public.owner_remove_walk_in(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.external_reservations er
    where er.id = p_id and er.source = 'walk_in' and (public.owns_court(er.court_id) or public.is_admin());
  if not found then
    raise exception 'Walk-in not found.' using errcode = 'P0002';
  end if;
end;
$$;

revoke execute on function public.owner_remove_walk_in(uuid) from public, anon;
grant execute on function public.owner_remove_walk_in(uuid) to authenticated;
