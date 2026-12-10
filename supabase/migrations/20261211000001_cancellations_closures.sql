-- Phase 5: cancellations and court closures.
--   * player_cancel_booking: until starts_at - venue cutoff for confirmed
--     bookings; a request still waiting for the owner can be cancelled any
--     time before it starts
--   * owner_cancel_booking: confirmed bookings, with a reason
--   * court_closures: created for one court or a whole venue; creating one
--     cancels every overlapping live booking in the same transaction
--   * closed hours: refused by booking_check, shown as "closed" by
--     get_court_week, skipped by search_available_courts

-- ---------------------------------------------------------------------------
-- Closures table
-- ---------------------------------------------------------------------------

create table public.court_closures (
  id uuid primary key default gen_random_uuid(),
  court_id uuid not null references public.courts (id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  during tstzrange generated always as (tstzrange(starts_at, ends_at, '[)')) stored,
  reason public.cancel_reason not null,
  note text check (note is null or char_length(note) <= 500),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at),
  check (extract(epoch from starts_at)::bigint % 3600 = 0),
  check (extract(epoch from ends_at)::bigint % 3600 = 0),
  check (ends_at - starts_at <= interval '92 days')
);

create index court_closures_court_idx on public.court_closures using gist (court_id, during);

create trigger court_closures_set_updated_at
  before update on public.court_closures
  for each row execute function public.set_updated_at();

-- Which closure cancelled a booking (null for other cancellations).
alter table public.bookings
  add column closure_id uuid references public.court_closures (id) on delete set null;

-- The public sees closures only through get_court_week (reason, no note).
alter table public.court_closures enable row level security;

create policy "court_closures: owner or admin"
  on public.court_closures for select
  to authenticated
  using (public.owns_court(court_id) or (select public.is_admin()));

revoke all on public.court_closures from anon, authenticated;
grant select on public.court_closures to authenticated;

-- ---------------------------------------------------------------------------
-- Labels
-- ---------------------------------------------------------------------------

create or replace function public.cancel_reason_label(p_reason public.cancel_reason)
returns text
language sql
immutable
set search_path = ''
as $$
  select case p_reason
    when 'rain' then 'Rain'
    when 'maintenance' then 'Maintenance'
    when 'private_event' then 'Private event'
    when 'emergency' then 'Emergency'
    else 'Other'
  end;
$$;

-- ---------------------------------------------------------------------------
-- Cancellations
-- ---------------------------------------------------------------------------

/**
 * Player cancels their own booking. Confirmed bookings: until
 * starts_at - venue.cancellation_cutoff_hours. A request still waiting for
 * the owner: any time before it starts.
 */
create or replace function public.player_cancel_booking(p_booking_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_b record;
  v_status public.booking_status;
begin
  select b.id, b.booked_by, b.status, b.respond_by, b.starts_at, v.cancellation_cutoff_hours, v.contact_number
    into v_b
    from public.bookings b
    join public.courts c on c.id = b.court_id
    join public.venues v on v.id = c.venue_id
    where b.id = p_booking_id
    for update of b;
  if not found or v_b.booked_by is distinct from v_uid then
    raise exception 'Booking not found.' using errcode = 'P0002';
  end if;

  v_status := public.effective_booking_status(v_b.status, v_b.respond_by);
  if v_status not in ('pending', 'accepted', 'auto_accepted') then
    raise exception 'This booking is already cancelled or declined.' using errcode = 'P0001';
  end if;
  if v_b.starts_at <= now() then
    raise exception 'This booking has already started.' using errcode = 'P0001';
  end if;
  if v_status <> 'pending' and now() > v_b.starts_at - make_interval(hours => v_b.cancellation_cutoff_hours) then
    raise exception 'It''s too late to cancel in the app. Please contact the venue.' using errcode = 'P0001';
  end if;

  update public.bookings
    set status = 'cancelled_by_player', cancelled_at = now()
    where id = p_booking_id;
end;
$$;

/** Owner cancels a confirmed booking with a reason (pending ones are rejected instead). */
create or replace function public.owner_cancel_booking(p_booking_id uuid, p_reason public.cancel_reason, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_b record;
  v_status public.booking_status;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  select b.id, b.status, b.respond_by, b.ends_at, v.owner_id
    into v_b
    from public.bookings b
    join public.courts c on c.id = b.court_id
    join public.venues v on v.id = c.venue_id
    where b.id = p_booking_id
    for update of b;
  if not found then
    raise exception 'Booking not found.' using errcode = 'P0002';
  end if;
  if v_b.owner_id is distinct from v_uid and not public.is_admin() then
    raise exception 'Only the venue owner can cancel this booking.' using errcode = '42501';
  end if;
  if p_reason is null then
    raise exception 'Choose a reason.' using errcode = 'P0001';
  end if;
  if v_note is not null and char_length(v_note) > 500 then
    raise exception 'Keep the note under 500 characters.' using errcode = 'P0001';
  end if;

  v_status := public.effective_booking_status(v_b.status, v_b.respond_by);
  if v_status = 'pending' then
    raise exception 'This is still a request. Reject it instead.' using errcode = 'P0001';
  end if;
  if v_status not in ('accepted', 'auto_accepted') then
    raise exception 'This booking is already cancelled or declined.' using errcode = 'P0001';
  end if;
  if v_b.ends_at <= now() then
    raise exception 'This booking has already ended.' using errcode = 'P0001';
  end if;

  update public.bookings
    set status = 'cancelled_by_owner', cancel_reason = p_reason, cancel_note = v_note, cancelled_at = now()
    where id = p_booking_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Closures
-- ---------------------------------------------------------------------------

-- Validate a closure request; returns the target court ids.
create or replace function public.closure_targets(
  p_venue_id uuid,
  p_court_ids uuid[],
  p_starts_at timestamptz,
  p_ends_at timestamptz
)
returns uuid[]
language plpgsql
stable
set search_path = ''
as $$
declare
  v_owner uuid;
  v_courts uuid[];
begin
  select owner_id into v_owner from public.venues where id = p_venue_id;
  if not found then
    raise exception 'Venue not found.' using errcode = 'P0002';
  end if;
  if v_owner is distinct from auth.uid() and not public.is_admin() then
    raise exception 'Only the venue owner can close its courts.' using errcode = '42501';
  end if;
  if p_starts_at is null or p_ends_at is null or p_ends_at <= p_starts_at then
    raise exception 'The closure must end after it starts.' using errcode = 'P0001';
  end if;
  if extract(epoch from p_starts_at)::bigint % 3600 <> 0 or extract(epoch from p_ends_at)::bigint % 3600 <> 0 then
    raise exception 'Closures start and end on the hour.' using errcode = 'P0001';
  end if;
  if p_ends_at <= now() then
    raise exception 'That time has already passed.' using errcode = 'P0001';
  end if;
  if p_ends_at - p_starts_at > interval '92 days' then
    raise exception 'A closure can be at most 92 days. Add another one for longer.' using errcode = 'P0001';
  end if;

  select array_agg(c.id order by c.name) into v_courts
    from public.courts c
    where c.venue_id = p_venue_id
      and (coalesce(cardinality(p_court_ids), 0) = 0 or c.id = any (p_court_ids));
  if v_courts is null or (coalesce(cardinality(p_court_ids), 0) > 0 and cardinality(v_courts) <> cardinality(p_court_ids)) then
    raise exception 'Pick courts from this venue.' using errcode = 'P0001';
  end if;
  return v_courts;
end;
$$;

/** Live bookings a closure would cancel (for the confirm step). */
create or replace function public.closure_conflicts(
  p_venue_id uuid,
  p_court_ids uuid[],
  p_starts_at timestamptz,
  p_ends_at timestamptz
)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::int
  from public.bookings b
  where b.court_id = any (public.closure_targets(p_venue_id, p_court_ids, p_starts_at, p_ends_at))
    and b.status in ('pending', 'accepted', 'auto_accepted')
    and b.during && tstzrange(p_starts_at, p_ends_at, '[)');
$$;

/**
 * Close courts for a time range (empty p_court_ids = every court of the
 * venue). Cancels every overlapping live booking with the same reason.
 * Returns {"closures": n, "cancelled": n}.
 */
create or replace function public.create_closure(
  p_venue_id uuid,
  p_court_ids uuid[],
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_reason public.cancel_reason,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_courts uuid[];
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_court uuid;
  v_closure uuid;
  v_cancelled integer := 0;
  v_n integer;
begin
  v_courts := public.closure_targets(p_venue_id, p_court_ids, p_starts_at, p_ends_at);
  if p_reason is null then
    raise exception 'Choose a reason.' using errcode = 'P0001';
  end if;
  if v_note is not null and char_length(v_note) > 500 then
    raise exception 'Keep the note under 500 characters.' using errcode = 'P0001';
  end if;

  foreach v_court in array v_courts loop
    insert into public.court_closures (court_id, starts_at, ends_at, reason, note, created_by)
      values (v_court, p_starts_at, p_ends_at, p_reason, v_note, auth.uid())
      returning id into v_closure;

    update public.bookings
      set status = 'cancelled_by_owner',
          cancel_reason = p_reason,
          cancel_note = coalesce(v_note, 'The court is closed at this time.'),
          cancelled_at = now(),
          closure_id = v_closure
      where court_id = v_court
        and status in ('pending', 'accepted', 'auto_accepted')
        and during && tstzrange(p_starts_at, p_ends_at, '[)');
    get diagnostics v_n = row_count;
    v_cancelled := v_cancelled + v_n;
  end loop;

  return jsonb_build_object('closures', cardinality(v_courts), 'cancelled', v_cancelled);
end;
$$;

/** Remove a closure that hasn't ended. Cancelled bookings stay cancelled. */
create or replace function public.delete_closure(p_closure_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_c record;
begin
  select cl.id, cl.ends_at, cl.court_id into v_c from public.court_closures cl where cl.id = p_closure_id;
  if not found or not (public.owns_court(v_c.court_id) or public.is_admin()) then
    raise exception 'Closure not found.' using errcode = 'P0002';
  end if;
  if v_c.ends_at <= now() then
    raise exception 'That closure has already ended.' using errcode = 'P0001';
  end if;
  delete from public.court_closures where id = p_closure_id;
end;
$$;

-- Calendars refresh when closures change.
create or replace function public.court_closures_broadcast()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_court uuid := coalesce(new.court_id, old.court_id);
begin
  begin
    perform realtime.send(jsonb_build_object('court_id', v_court), 'slots_changed', 'court:' || v_court::text, false);
  exception when others then
    null;
  end;
  return null;
end;
$$;

create trigger court_closures_broadcast
  after insert or update or delete on public.court_closures
  for each row execute function public.court_closures_broadcast();

-- ---------------------------------------------------------------------------
-- Closed hours in booking, calendar and search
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

-- New column (closed_reason) changes the return type, so drop and recreate.
drop function public.get_court_week(uuid, date);

/**
 * Every hour of the week for one court (7 × 24 rows). Never exposes who
 * booked; is_mine flags the caller's own.
 *   state: past | closed | pending | booked | outside | unavailable | available
 *   closed_reason: the closure's reason label when state = closed
 */
create or replace function public.get_court_week(p_court_id uuid, p_week_start date)
returns table (slot_start timestamptz, day date, hour integer, state text, rate numeric, is_mine boolean, closed_reason text)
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
      when b.status is not null then 'booked'
      when not o.is_open then 'outside'
      when not v_court.is_active or v_court.bookable_until is null or s.day > v_court.bookable_until or r.rate is null
        then 'unavailable'
      else 'available'
    end,
    case when o.is_open then r.rate end,
    coalesce(b.booked_by = auth.uid(), false),
    case when cl.reason is not null and s.slot_start > now() then public.cancel_reason_label(cl.reason) end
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
    select bk.status, bk.respond_by, bk.booked_by from public.bookings bk
    where bk.court_id = p_court_id
      and bk.status in ('pending', 'accepted', 'auto_accepted')
      and bk.during && tstzrange(s.slot_start, s.slot_start + interval '1 hour', '[)')
    limit 1
  ) b on true
  left join lateral (
    select c2.reason from public.court_closures c2
    where c2.court_id = p_court_id
      and c2.during && tstzrange(s.slot_start, s.slot_start + interval '1 hour', '[)')
    order by c2.starts_at
    limit 1
  ) cl on true
  order by s.slot_start;
end;
$$;

-- Search: same as Phase 4, plus closed courts are skipped.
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
      select 1 from public.court_closures cl
      where cl.court_id = c.id and cl.during && tstzrange(v_starts, v_ends, '[)')
    )
  order by q.sum_rate, v.name, c.name;
end;
$$;

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------

revoke execute on function
  public.closure_targets(uuid, uuid[], timestamptz, timestamptz),
  public.court_closures_broadcast()
from public, anon, authenticated;

revoke execute on function
  public.player_cancel_booking(uuid),
  public.owner_cancel_booking(uuid, public.cancel_reason, text),
  public.closure_conflicts(uuid, uuid[], timestamptz, timestamptz),
  public.create_closure(uuid, uuid[], timestamptz, timestamptz, public.cancel_reason, text),
  public.delete_closure(uuid)
from public, anon;

grant execute on function
  public.player_cancel_booking(uuid),
  public.owner_cancel_booking(uuid, public.cancel_reason, text),
  public.closure_conflicts(uuid, uuid[], timestamptz, timestamptz),
  public.create_closure(uuid, uuid[], timestamptz, timestamptz, public.cancel_reason, text),
  public.delete_closure(uuid)
to authenticated;

grant execute on function public.get_court_week(uuid, date) to anon, authenticated;
grant execute on function public.cancel_reason_label(public.cancel_reason) to anon, authenticated;
