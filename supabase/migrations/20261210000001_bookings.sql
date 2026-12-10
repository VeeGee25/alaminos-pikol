-- Phase 3: bookings core.
--   * bookings table with an exclusion constraint that holds the slot while a
--     booking is pending, accepted or auto-accepted
--   * pricing / quote / create / decide RPCs (all business rules live here)
--   * get_court_week: one row per hour with its state and price, no names
--   * auto-accept job (pg_cron, every minute)
--   * realtime: a public "court:<id>" broadcast (court id only) for calendars,
--     plus postgres_changes on bookings for the booker and the venue owner

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------

create type public.booking_status as enum (
  'pending', 'accepted', 'auto_accepted', 'rejected', 'cancelled_by_player', 'cancelled_by_owner'
);
create type public.payment_method as enum ('gcash_qr', 'pay_at_venue');
create type public.payment_status as enum ('unpaid', 'proof_submitted', 'paid', 'not_applicable');
create type public.cancel_reason as enum ('rain', 'maintenance', 'private_event', 'emergency', 'other');

-- ---------------------------------------------------------------------------
-- Table
-- ---------------------------------------------------------------------------

create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  -- restrict: a court or player with booking history can't be deleted.
  court_id uuid not null references public.courts (id) on delete restrict,
  booked_by uuid not null references public.profiles (id) on delete restrict,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  hours integer not null,
  during tstzrange generated always as (tstzrange(starts_at, ends_at, '[)')) stored,
  -- [{"start": "<timestamptz>", "rate": 200}, ...], one entry per hour.
  price_breakdown jsonb not null check (jsonb_typeof(price_breakdown) = 'array'),
  total_amount numeric(10, 2) not null check (total_amount >= 0),
  status public.booking_status not null default 'pending',
  respond_by timestamptz,
  decided_at timestamptz,
  decided_by uuid references public.profiles (id) on delete set null,
  rejection_reason text check (rejection_reason is null or char_length(rejection_reason) <= 500),
  cancel_reason public.cancel_reason,
  cancel_note text check (cancel_note is null or char_length(cancel_note) <= 500),
  cancelled_at timestamptz,
  payment_method public.payment_method not null,
  payment_status public.payment_status not null default 'unpaid',
  payment_reference text check (payment_reference is null or char_length(payment_reference) <= 100),
  payment_proof_path text,
  payment_note text check (payment_note is null or char_length(payment_note) <= 500),
  paid_confirmed_at timestamptz,
  is_no_show boolean not null default false,
  is_open_play boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at),
  -- Whole hours (epoch seconds divisible by 3600; Manila is UTC+8, so this is
  -- also on the hour locally).
  check (extract(epoch from starts_at)::bigint % 3600 = 0),
  check (extract(epoch from ends_at)::bigint % 3600 = 0),
  check (hours * 3600 = extract(epoch from ends_at - starts_at)::bigint),
  check (hours between 1 and 12),
  check (status <> 'pending' or respond_by is not null),
  check (status <> 'rejected' or rejection_reason is not null),
  -- The slot hold: no two live bookings may overlap on the same court.
  constraint bookings_no_overlap
    exclude using gist (court_id with =, during with &&)
    where (status in ('pending', 'accepted', 'auto_accepted'))
);

create index bookings_court_time_idx on public.bookings (court_id, starts_at);
create index bookings_booked_by_idx on public.bookings (booked_by, starts_at desc);
create index bookings_pending_idx on public.bookings (respond_by) where status = 'pending';

create trigger bookings_set_updated_at
  before update on public.bookings
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Status helpers
-- ---------------------------------------------------------------------------

-- Cron can lag up to a minute, so everything that reads a status treats a
-- pending booking past its respond_by as auto-accepted.
create or replace function public.effective_booking_status(p_status public.booking_status, p_respond_by timestamptz)
returns public.booking_status
language sql
stable
set search_path = ''
as $$
  select case
    when p_status = 'pending' and p_respond_by is not null and p_respond_by <= now() then 'auto_accepted'::public.booking_status
    else p_status
  end;
$$;

-- Bookings that start less than 30 minutes from now skip the owner.
create or replace function public.booking_initial_status(p_starts_at timestamptz, p_now timestamptz)
returns public.booking_status
language sql
immutable
set search_path = ''
as $$
  select case
    when p_starts_at < p_now + interval '30 minutes' then 'auto_accepted'::public.booking_status
    else 'pending'::public.booking_status
  end;
$$;

-- ---------------------------------------------------------------------------
-- Pricing
-- ---------------------------------------------------------------------------

-- Each hour of a prospective booking, looked up by its own Manila weekday and
-- hour (a 23:00–01:00 booking uses Monday's rules for 23:00 and Tuesday's for
-- 00:00). rate is null when no rule covers the hour.
create or replace function public.court_slot_rates(p_court_id uuid, p_starts_at timestamptz, p_hours integer)
returns table (slot_start timestamptz, local_date date, weekday smallint, hour integer, is_open boolean, rate numeric)
language sql
stable
set search_path = ''
as $$
  select
    s.slot_start,
    s.local_ts::date,
    extract(dow from s.local_ts)::smallint,
    extract(hour from s.local_ts)::int,
    exists (
      select 1 from public.court_open_hours h
      where h.court_id = p_court_id
        and h.weekday = extract(dow from s.local_ts)
        and h.hour_range @> extract(hour from s.local_ts)::int
    ),
    (
      select r.hourly_rate from public.court_rate_rules r
      where r.court_id = p_court_id
        and r.weekday = extract(dow from s.local_ts)
        and r.hour_range @> extract(hour from s.local_ts)::int
    )
  from generate_series(0, p_hours - 1) as i
  cross join lateral (
    select p_starts_at + make_interval(hours => i) as slot_start,
           (p_starts_at + make_interval(hours => i)) at time zone 'Asia/Manila' as local_ts
  ) s
  order by s.slot_start;
$$;

/**
 * Validate a prospective booking and price it. Raises a player-facing message
 * (P0001) when it can't be booked. Returns
 *   {"starts_at", "ends_at", "hours", "breakdown": [{"start", "rate"}], "total"}
 */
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

  v_ends_at := p_starts_at + make_interval(hours => p_hours);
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

-- Public price quote for the booking sheet (same checks as create_booking).
create or replace function public.quote_booking(p_court_id uuid, p_starts_at timestamptz, p_hours integer)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select public.booking_check(p_court_id, p_starts_at, p_hours);
$$;

-- ---------------------------------------------------------------------------
-- Booking RPCs (the only way to write bookings)
-- ---------------------------------------------------------------------------

create or replace function public.create_booking(
  p_court_id uuid,
  p_starts_at timestamptz,
  p_hours integer,
  p_payment_method public.payment_method
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_profile record;
  v_quote jsonb;
  v_status public.booking_status;
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'Log in to book a court.' using errcode = '42501';
  end if;
  select profile_completed, is_suspended into v_profile from public.profiles where id = v_uid;
  if not found or not v_profile.profile_completed then
    raise exception 'Add your name and mobile number before booking.' using errcode = 'P0001';
  end if;
  if v_profile.is_suspended then
    raise exception 'Your account is suspended, so you can''t book right now.' using errcode = '42501';
  end if;
  if p_payment_method is null then
    raise exception 'Choose how you''ll pay.' using errcode = 'P0001';
  end if;

  v_quote := public.booking_check(p_court_id, p_starts_at, p_hours);
  v_status := public.booking_initial_status(p_starts_at, now());

  begin
    insert into public.bookings (
      court_id, booked_by, starts_at, ends_at, hours, price_breakdown, total_amount,
      status, respond_by, decided_at, payment_method
    ) values (
      p_court_id, v_uid, p_starts_at, (v_quote ->> 'ends_at')::timestamptz, p_hours,
      v_quote -> 'breakdown', (v_quote ->> 'total')::numeric,
      v_status,
      case when v_status = 'pending' then now() + interval '5 minutes' end,
      case when v_status = 'auto_accepted' then now() end,
      p_payment_method
    )
    returning id into v_id;
  exception when exclusion_violation then
    raise exception 'Someone just booked part of that time. Pick another slot.' using errcode = 'P0001';
  end;

  return v_id;
end;
$$;

/**
 * Owner accepts or rejects a pending booking. If the 5-minute window has
 * already passed, the booking is auto-accepted instead and that status is
 * returned (no error), so the owner sees what actually happened.
 */
create or replace function public.owner_decide_booking(p_booking_id uuid, p_decision text, p_reason text default null)
returns public.booking_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_booking record;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  if p_decision not in ('accept', 'reject') then
    raise exception 'Unknown decision.' using errcode = '22023';
  end if;

  select b.id, b.status, b.respond_by, v.owner_id
    into v_booking
    from public.bookings b
    join public.courts c on c.id = b.court_id
    join public.venues v on v.id = c.venue_id
    where b.id = p_booking_id
    for update of b;
  if not found then
    raise exception 'Booking not found.' using errcode = 'P0002';
  end if;
  if v_booking.owner_id is distinct from v_uid and not public.is_admin() then
    raise exception 'Only the venue owner can respond to this booking.' using errcode = '42501';
  end if;

  if v_booking.status <> 'pending' then
    raise exception 'This booking was already handled.' using errcode = 'P0001';
  end if;

  if v_booking.respond_by <= now() then
    update public.bookings
      set status = 'auto_accepted', decided_at = respond_by
      where id = p_booking_id;
    return 'auto_accepted';
  end if;

  if p_decision = 'accept' then
    update public.bookings
      set status = 'accepted', decided_at = now(), decided_by = v_uid
      where id = p_booking_id;
    return 'accepted';
  end if;

  if v_reason is null or char_length(v_reason) < 3 then
    raise exception 'Add a short reason for the player.' using errcode = 'P0001';
  end if;
  if char_length(v_reason) > 500 then
    raise exception 'Keep the reason under 500 characters.' using errcode = 'P0001';
  end if;
  update public.bookings
    set status = 'rejected', decided_at = now(), decided_by = v_uid, rejection_reason = v_reason
    where id = p_booking_id;
  return 'rejected';
end;
$$;

-- Flip pending bookings whose 5-minute window has passed. Runs every minute.
create or replace function public.auto_accept_expired_bookings()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  update public.bookings
    set status = 'auto_accepted', decided_at = respond_by
    where status = 'pending' and respond_by <= now();
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- ---------------------------------------------------------------------------
-- Weekly calendar
-- ---------------------------------------------------------------------------

/**
 * Every hour of the week starting at p_week_start (a Manila date) for one
 * court: 7 × 24 rows. Never exposes who booked; is_mine flags the caller's own.
 *   state: past | pending | booked | outside | unavailable | available
 *     outside      not within opening hours
 *     unavailable  open, but not bookable (after bookable_until, court
 *                  inactive, or no rate)
 * rate is the hourly price whenever the hour is open and priced.
 */
create or replace function public.get_court_week(p_court_id uuid, p_week_start date)
returns table (slot_start timestamptz, day date, hour integer, state text, rate numeric, is_mine boolean)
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
      when b.status is not null and public.effective_booking_status(b.status, b.respond_by) = 'pending' then 'pending'
      when b.status is not null then 'booked'
      when not o.is_open then 'outside'
      when not v_court.is_active or v_court.bookable_until is null or s.day > v_court.bookable_until or r.rate is null
        then 'unavailable'
      else 'available'
    end,
    case when o.is_open then r.rate end,
    coalesce(b.booked_by = auth.uid(), false)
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
  order by s.slot_start;
end;
$$;

-- ---------------------------------------------------------------------------
-- Realtime
-- ---------------------------------------------------------------------------

-- Calendars subscribe to the public "court:<id>" topic and refetch the week.
-- The payload carries only the court id, so nobody learns who booked.
create or replace function public.bookings_broadcast_court()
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
    -- Realtime is best-effort; never fail a booking because of it.
    null;
  end;
  return null;
end;
$$;

create trigger bookings_broadcast_court
  after insert or delete or update of status, starts_at, ends_at on public.bookings
  for each row execute function public.bookings_broadcast_court();

-- Bookers and venue owners get row changes through RLS-filtered postgres_changes.
alter publication supabase_realtime add table public.bookings;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table public.bookings enable row level security;

create policy "bookings: booker, venue owner or admin"
  on public.bookings for select
  to authenticated
  using (booked_by = (select auth.uid()) or public.owns_court(court_id) or (select public.is_admin()));

-- No direct writes: everything goes through the RPCs above.
revoke all on public.bookings from anon, authenticated;
grant select on public.bookings to authenticated;

-- Players keep seeing the court and venue of their bookings even if the court
-- is later made inactive or the venue unpublished.
create or replace function public.has_booking_on_court(p_court_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.bookings where court_id = p_court_id and booked_by = auth.uid());
$$;

create or replace function public.has_booking_at_venue(p_venue_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.bookings b join public.courts c on c.id = b.court_id
    where c.venue_id = p_venue_id and b.booked_by = auth.uid()
  );
$$;

-- Owners can see the name and mobile number of players who booked their courts.
create or replace function public.is_player_of_mine(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.bookings b
    join public.courts c on c.id = b.court_id
    join public.venues v on v.id = c.venue_id
    where b.booked_by = p_user_id and v.owner_id = auth.uid()
  );
$$;

create policy "courts: courts the user booked"
  on public.courts for select
  to authenticated
  using (public.has_booking_on_court(id));

create policy "venues: venues the user booked"
  on public.venues for select
  to authenticated
  using (public.has_booking_at_venue(id));

create policy "profiles: owners read their players"
  on public.profiles for select
  to authenticated
  using (public.is_player_of_mine(id));

-- ---------------------------------------------------------------------------
-- Function grants
-- ---------------------------------------------------------------------------

-- Internal only (called from the security definer functions above).
revoke execute on function
  public.court_slot_rates(uuid, timestamptz, integer),
  public.booking_check(uuid, timestamptz, integer),
  public.auto_accept_expired_bookings(),
  public.bookings_broadcast_court()
from public, anon, authenticated;

revoke execute on function
  public.create_booking(uuid, timestamptz, integer, public.payment_method),
  public.owner_decide_booking(uuid, text, text),
  public.has_booking_on_court(uuid),
  public.has_booking_at_venue(uuid),
  public.is_player_of_mine(uuid)
from public, anon;

grant execute on function
  public.create_booking(uuid, timestamptz, integer, public.payment_method),
  public.owner_decide_booking(uuid, text, text),
  public.has_booking_on_court(uuid),
  public.has_booking_at_venue(uuid),
  public.is_player_of_mine(uuid)
to authenticated;

grant execute on function
  public.quote_booking(uuid, timestamptz, integer),
  public.get_court_week(uuid, date),
  public.effective_booking_status(public.booking_status, timestamptz),
  public.booking_initial_status(timestamptz, timestamptz)
to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Scheduled job
-- ---------------------------------------------------------------------------

select cron.schedule('auto-accept-bookings', '* * * * *', $$select public.auto_accept_expired_bookings()$$);
