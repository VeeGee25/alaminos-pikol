-- Google Sheets sync, stage 1 (see google-sheets-sync-plan.md):
--   * external_reservations: reservations taken outside the app. They have no
--     player account or price, so they are not rows in bookings.
--   * A trigger on both tables keeps them from overlapping.
--   * Quotes, the weekly calendar and search treat them as taken.

create table public.external_reservations (
  id uuid primary key default gen_random_uuid(),
  court_id uuid not null references public.courts (id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  during tstzrange generated always as (tstzrange(starts_at, ends_at, '[)')) stored,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  notes text check (notes is null or char_length(notes) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at),
  check (extract(epoch from starts_at)::bigint % 3600 = 0),
  check (extract(epoch from ends_at)::bigint % 3600 = 0),
  check (ends_at - starts_at <= interval '12 hours'),
  constraint external_reservations_no_overlap
    exclude using gist (court_id with =, during with &&)
);

create trigger external_reservations_set_updated_at
  before update on public.external_reservations
  for each row execute function public.set_updated_at();

-- Names are for the venue owner only; the public sees "booked" through get_court_week.
alter table public.external_reservations enable row level security;

create policy "external_reservations: owner or admin"
  on public.external_reservations for select
  to authenticated
  using (public.owns_court(court_id) or (select public.is_admin()));

revoke all on public.external_reservations from anon, authenticated;
grant select on public.external_reservations to authenticated;

-- ---------------------------------------------------------------------------
-- No double bookings across the two tables
-- ---------------------------------------------------------------------------

-- An exclusion constraint covers one table only. The lock makes writers for a
-- court take turns, so two of them can't both pass the check.
create or replace function public.court_hold_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_taken boolean;
  v_range tstzrange := tstzrange(new.starts_at, new.ends_at, '[)');
begin
  if tg_table_name = 'bookings' then
    -- Only a booking that is taking a slot needs the check.
    if new.status not in ('pending', 'accepted', 'auto_accepted') then
      return new;
    end if;
    if tg_op = 'UPDATE'
       and old.status in ('pending', 'accepted', 'auto_accepted')
       and (old.court_id, old.starts_at, old.ends_at) = (new.court_id, new.starts_at, new.ends_at) then
      return new;
    end if;
  end if;

  perform pg_advisory_xact_lock(hashtextextended(new.court_id::text, 0));

  if tg_table_name = 'bookings' then
    select exists (
      select 1 from public.external_reservations er where er.court_id = new.court_id and er.during && v_range
    ) into v_taken;
  else
    select exists (
      select 1 from public.bookings b
      where b.court_id = new.court_id
        and b.status in ('pending', 'accepted', 'auto_accepted')
        and b.during && v_range
    ) into v_taken;
  end if;

  if v_taken then
    -- Same code as the single-table constraints, so callers handle both alike.
    raise exception 'That time is already reserved.' using errcode = 'exclusion_violation';
  end if;
  return new;
end;
$$;

revoke execute on function public.court_hold_guard() from public, anon, authenticated;

create trigger bookings_court_hold_guard
  before insert or update of court_id, starts_at, ends_at, status on public.bookings
  for each row execute function public.court_hold_guard();

create trigger external_reservations_court_hold_guard
  before insert or update of court_id, starts_at, ends_at on public.external_reservations
  for each row execute function public.court_hold_guard();

-- ---------------------------------------------------------------------------
-- Live calendars
-- ---------------------------------------------------------------------------

-- Public calendars: same court topic as bookings (the payload is only the court id).
create trigger external_reservations_broadcast
  after insert or update or delete on public.external_reservations
  for each row execute function public.bookings_broadcast_court();

-- Owner calendar: row changes, filtered by RLS.
alter publication supabase_realtime add table public.external_reservations;

-- ---------------------------------------------------------------------------
-- Availability (latest definitions, now also counting external reservations)
-- ---------------------------------------------------------------------------

create or replace function public.booking_check(p_court_id uuid, p_starts_at timestamptz, p_hours integer)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_court record;
  v_ends_at timestamptz;
  v_bad record;
  v_closed public.cancel_reason;
  v_breakdown jsonb;
  v_total numeric;
begin
  if p_hours is null or p_hours < 1 or p_hours > 12 then
    raise exception 'Pick between 1 and 12 hours.' using errcode = 'P0001';
  end if;
  if p_starts_at is null or extract(epoch from p_starts_at)::bigint % 3600 <> 0 then
    raise exception 'Bookings start on the hour.' using errcode = 'P0001';
  end if;
  if p_starts_at <= now() then
    raise exception 'That time has already started. Pick a later slot.' using errcode = 'P0001';
  end if;
  v_ends_at := p_starts_at + make_interval(hours => p_hours);

  select c.is_active, c.bookable_until, v.is_published, v.is_suspended
    into v_court
    from public.courts c join public.venues v on v.id = c.venue_id
    where c.id = p_court_id;
  if not found or not v_court.is_active or not v_court.is_published or v_court.is_suspended then
    raise exception 'This court isn''t taking bookings right now.' using errcode = 'P0001';
  end if;

  select * into v_bad
    from public.court_slot_rates(p_court_id, p_starts_at, p_hours) s
    where v_court.bookable_until is null or s.local_date > v_court.bookable_until
    limit 1;
  if found then
    if v_court.bookable_until is null then
      raise exception 'This court isn''t taking bookings yet.' using errcode = 'P0001';
    end if;
    raise exception 'Bookings for this court are open through %.', to_char(v_court.bookable_until, 'FMMonth FMDD, YYYY')
      using errcode = 'P0001';
  end if;

  if exists (select 1 from public.court_slot_rates(p_court_id, p_starts_at, p_hours) s where not s.is_open) then
    raise exception 'Part of that time is outside the court''s opening hours.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.court_slot_rates(p_court_id, p_starts_at, p_hours) s where s.rate is null) then
    raise exception 'Part of that time has no rate yet. Please contact the venue.' using errcode = 'P0001';
  end if;

  select cl.reason into v_closed
    from public.court_closures cl
    where cl.court_id = p_court_id and cl.during && tstzrange(p_starts_at, v_ends_at, '[)')
    order by cl.starts_at
    limit 1;
  if found then
    raise exception 'The court is closed for part of that time (%).', lower(public.cancel_reason_label(v_closed))
      using errcode = 'P0001';
  end if;

  if exists (
    select 1 from public.bookings b
    where b.court_id = p_court_id
      and b.status in ('pending', 'accepted', 'auto_accepted')
      and b.during && tstzrange(p_starts_at, v_ends_at, '[)')
  ) or exists (
    select 1 from public.external_reservations er
    where er.court_id = p_court_id and er.during && tstzrange(p_starts_at, v_ends_at, '[)')
  ) then
    raise exception 'Part of that time is already taken. Pick another slot.' using errcode = 'P0001';
  end if;

  select jsonb_agg(jsonb_build_object('start', s.slot_start, 'rate', s.rate) order by s.slot_start), sum(s.rate)
    into v_breakdown, v_total
    from public.court_slot_rates(p_court_id, p_starts_at, p_hours) s;

  return jsonb_build_object(
    'starts_at', p_starts_at,
    'ends_at', v_ends_at,
    'hours', p_hours,
    'breakdown', v_breakdown,
    'total', v_total
  );
end;
$$;

create or replace function public.get_court_week(p_court_id uuid, p_week_start date)
returns table (
  slot_start timestamptz, day date, hour integer, state text, rate numeric, is_mine boolean, closed_reason text,
  open_play_id uuid, spots_left integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_court record;
begin
  select c.id, c.is_active, c.bookable_until into v_court from public.courts c where c.id = p_court_id;
  if not found or not (
    public.court_is_public(p_court_id) or public.owns_court(p_court_id) or public.is_admin()
  ) then
    raise exception 'Court not found.' using errcode = 'P0002';
  end if;

  return query
  with slots as (
    select
      (p_week_start + d) as day,
      h as hour,
      ((p_week_start + d) + make_interval(hours => h)) at time zone 'Asia/Manila' as slot_start,
      extract(dow from (p_week_start + d))::smallint as weekday
    from generate_series(0, 6) as d, generate_series(0, 23) as h
  )
  select
    s.slot_start,
    s.day,
    s.hour,
    case
      when s.slot_start <= now() then 'past'
      when cl.reason is not null then 'closed'
      when b.status is not null and public.effective_booking_status(b.status, b.respond_by) = 'pending' then 'pending'
      when op.id is not null then 'open_play'
      when b.status is not null or ex.taken then 'booked'
      when not o.is_open then 'outside'
      when not v_court.is_active or v_court.bookable_until is null or s.day > v_court.bookable_until or r.rate is null
        then 'unavailable'
      else 'available'
    end,
    case when o.is_open then r.rate end,
    coalesce(b.booked_by = auth.uid(), false),
    case when cl.reason is not null and s.slot_start > now() then public.cancel_reason_label(cl.reason) end,
    case when s.slot_start > now() and cl.reason is null then op.id end,
    case when s.slot_start > now() and cl.reason is null then op.spots_left end
  from slots s
  cross join lateral (
    select exists (
      select 1 from public.court_open_hours oh
      where oh.court_id = p_court_id and oh.weekday = s.weekday and oh.hour_range @> s.hour
    ) as is_open
  ) o
  left join lateral (
    select rr.hourly_rate as rate from public.court_rate_rules rr
    where rr.court_id = p_court_id and rr.weekday = s.weekday and rr.hour_range @> s.hour
  ) r on true
  left join lateral (
    select bk.id, bk.status, bk.respond_by, bk.booked_by from public.bookings bk
    where bk.court_id = p_court_id
      and bk.status in ('pending', 'accepted', 'auto_accepted')
      and bk.during && tstzrange(s.slot_start, s.slot_start + interval '1 hour', '[)')
    limit 1
  ) b on true
  left join lateral (
    select ops.id, greatest(ops.max_players - public.open_play_taken(ops.id), 0) as spots_left
    from public.open_play_sessions ops
    where ops.booking_id = b.id and ops.status in ('open', 'full')
  ) op on true
  left join lateral (
    select c2.reason from public.court_closures c2
    where c2.court_id = p_court_id
      and c2.during && tstzrange(s.slot_start, s.slot_start + interval '1 hour', '[)')
    order by c2.starts_at
    limit 1
  ) cl on true
  cross join lateral (
    select exists (
      select 1 from public.external_reservations er
      where er.court_id = p_court_id
        and er.during && tstzrange(s.slot_start, s.slot_start + interval '1 hour', '[)')
    ) as taken
  ) ex
  order by s.slot_start;
end;
$$;

create or replace function public.search_available_courts(
  p_date date,
  p_start_hour integer,
  p_hours integer,
  p_indoor boolean default null,
  p_lights boolean default null,
  p_max_total numeric default null,
  p_venue_id uuid default null
)
returns table (
  court_id uuid,
  court_name text,
  is_indoor boolean,
  has_lights boolean,
  surface text,
  venue_id uuid,
  venue_name text,
  venue_slug text,
  barangay text,
  cover_path text,
  starts_at timestamptz,
  ends_at timestamptz,
  hours integer,
  total numeric,
  min_rate numeric,
  max_rate numeric
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_starts timestamptz;
  v_ends timestamptz;
  v_last_date date;
begin
  if p_date is null or p_start_hour is null or p_start_hour not between 0 and 23
     or p_hours is null or p_hours not between 1 and 12 then
    raise exception 'Pick a date, a start time and 1 to 12 hours.' using errcode = '22023';
  end if;

  v_starts := (p_date + make_interval(hours => p_start_hour)) at time zone 'Asia/Manila';
  v_ends := v_starts + make_interval(hours => p_hours);
  if v_starts <= now() then
    return;
  end if;
  v_last_date := ((v_ends - interval '1 hour') at time zone 'Asia/Manila')::date;

  return query
  select
    c.id,
    c.name,
    c.is_indoor,
    c.has_lights,
    c.surface,
    v.id,
    v.name,
    v.slug,
    v.barangay,
    (select ph.path from public.venue_photos ph where ph.venue_id = v.id order by ph.sort_order, ph.created_at limit 1),
    v_starts,
    v_ends,
    p_hours,
    q.sum_rate,
    q.lo_rate,
    q.hi_rate
  from public.courts c
  join public.venues v on v.id = c.venue_id
  cross join lateral (
    select
      sum(s.rate) as sum_rate,
      min(s.rate) as lo_rate,
      max(s.rate) as hi_rate,
      bool_and(s.is_open and s.rate is not null) as all_ok
    from public.court_slot_rates(c.id, v_starts, p_hours) s
  ) q
  where c.is_active
    and v.is_published
    and not v.is_suspended
    and c.bookable_until is not null
    and c.bookable_until >= v_last_date
    and (p_indoor is null or c.is_indoor = p_indoor)
    and (p_lights is null or not p_lights or c.has_lights)
    and (p_venue_id is null or v.id = p_venue_id)
    and q.all_ok
    and (p_max_total is null or q.sum_rate <= p_max_total)
    and not exists (
      select 1 from public.bookings b
      where b.court_id = c.id
        and b.status in ('pending', 'accepted', 'auto_accepted')
        and b.during && tstzrange(v_starts, v_ends, '[)')
    )
    and not exists (
      select 1 from public.external_reservations er
      where er.court_id = c.id and er.during && tstzrange(v_starts, v_ends, '[)')
    )
    and not exists (
      select 1 from public.court_closures cl
      where cl.court_id = c.id and cl.during && tstzrange(v_starts, v_ends, '[)')
    )
  order by q.sum_rate, v.name, c.name;
end;
$$;
