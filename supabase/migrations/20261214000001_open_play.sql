-- Phase 8: Open Play.
--   * open_play_sessions: one per booking. A player hosts on their own
--     confirmed booking; an owner hosts on their own court, which creates an
--     accepted booking with payment status not_applicable.
--   * open_play_participants: the host is the first participant (max_players
--     includes them). A partial unique index allows one active row per person;
--     leaving sets left_at, so people can leave and join again.
--   * join_open_play locks the session row, so concurrent joins never overfill.
--   * When the booking is cancelled or rejected the session is cancelled and
--     everyone in it is notified.
--   * Public reads go through list_open_play / get_open_play (host first name
--     only; the host's mobile is shown to people who joined).
--   * get_court_week shows open sessions as "open_play" with spots left.

-- ---------------------------------------------------------------------------
-- Types and tables
-- ---------------------------------------------------------------------------

create type public.skill_level as enum ('beginner', 'intermediate', 'advanced', 'all');
create type public.open_play_status as enum ('open', 'full', 'cancelled', 'completed');

create table public.open_play_sessions (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null unique references public.bookings (id) on delete restrict,
  host_id uuid not null references public.profiles (id) on delete restrict,
  title text not null check (char_length(btrim(title)) between 3 and 80),
  description text check (description is null or char_length(description) <= 1000),
  max_players integer not null check (max_players between 2 and 24),
  price_per_person numeric(10, 2) not null check (price_per_person between 0 and 10000),
  skill_level public.skill_level not null default 'all',
  status public.open_play_status not null default 'open',
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status <> 'cancelled' or cancelled_at is not null)
);

create index open_play_sessions_host_idx on public.open_play_sessions (host_id);
create index open_play_sessions_live_idx on public.open_play_sessions (status) where status in ('open', 'full');

create trigger open_play_sessions_set_updated_at
  before update on public.open_play_sessions
  for each row execute function public.set_updated_at();

create table public.open_play_participants (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.open_play_sessions (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete restrict,
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (left_at is null or left_at >= joined_at)
);

create unique index open_play_participants_one_active
  on public.open_play_participants (session_id, user_id) where left_at is null;
create index open_play_participants_user_idx on public.open_play_participants (user_id) where left_at is null;

create trigger open_play_participants_set_updated_at
  before update on public.open_play_participants
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

/** People in the session right now (the host included). */
create or replace function public.open_play_taken(p_session_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::int from public.open_play_participants
  where session_id = p_session_id and left_at is null;
$$;

/** "Ana" from "Ana Dela Cruz": the only part of a name shown publicly. */
create or replace function public.first_name(p_full_name text)
returns text
language sql
immutable
set search_path = ''
as $$
  select coalesce(nullif(split_part(btrim(coalesce(p_full_name, '')), ' ', 1), ''), 'A player');
$$;

create or replace function public.skill_level_label(p_level public.skill_level)
returns text
language sql
immutable
set search_path = ''
as $$
  select case p_level
    when 'beginner' then 'Beginner'
    when 'intermediate' then 'Intermediate'
    when 'advanced' then 'Advanced'
    else 'All levels'
  end;
$$;

-- Validate the host's session details (shared by both create RPCs).
create or replace function public.open_play_check_details(
  p_title text,
  p_max_players integer,
  p_price_per_person numeric
)
returns void
language plpgsql
immutable
set search_path = ''
as $$
begin
  if char_length(btrim(coalesce(p_title, ''))) not between 3 and 80 then
    raise exception 'Give the session a title (3 to 80 characters).' using errcode = 'P0001';
  end if;
  if p_max_players is null or p_max_players not between 2 and 24 then
    raise exception 'Max players must be between 2 and 24, including you.' using errcode = 'P0001';
  end if;
  if p_price_per_person is null or p_price_per_person < 0 or p_price_per_person > 10000 then
    raise exception 'Set a price per person from ₱0 to ₱10,000.' using errcode = 'P0001';
  end if;
end;
$$;

-- Insert the session and its host as the first participant.
create or replace function public.open_play_insert(
  p_booking_id uuid,
  p_host_id uuid,
  p_title text,
  p_max_players integer,
  p_price_per_person numeric,
  p_skill_level public.skill_level,
  p_description text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_desc text := nullif(btrim(coalesce(p_description, '')), '');
begin
  if v_desc is not null and char_length(v_desc) > 1000 then
    raise exception 'Keep the description under 1,000 characters.' using errcode = 'P0001';
  end if;
  begin
    insert into public.open_play_sessions (booking_id, host_id, title, description, max_players, price_per_person, skill_level)
    values (p_booking_id, p_host_id, btrim(p_title), v_desc, p_max_players, round(p_price_per_person, 2), coalesce(p_skill_level, 'all'))
    returning id into v_id;
  exception when unique_violation then
    raise exception 'This booking already has an Open Play session.' using errcode = 'P0001';
  end;
  insert into public.open_play_participants (session_id, user_id) values (v_id, p_host_id);
  update public.bookings set is_open_play = true where id = p_booking_id;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Creating sessions
-- ---------------------------------------------------------------------------

/** A player opens their own confirmed, upcoming booking to others. */
create or replace function public.create_open_play(
  p_booking_id uuid,
  p_title text,
  p_max_players integer,
  p_price_per_person numeric,
  p_skill_level public.skill_level default 'all',
  p_description text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_b record;
begin
  if v_uid is null then
    raise exception 'Log in to host Open Play.' using errcode = '42501';
  end if;
  if exists (select 1 from public.profiles where id = v_uid and is_suspended) then
    raise exception 'Your account is suspended, so you can''t host Open Play right now.' using errcode = '42501';
  end if;

  select b.id, b.booked_by, b.status, b.respond_by, b.starts_at
    into v_b
    from public.bookings b
    where b.id = p_booking_id
    for update;
  if not found or v_b.booked_by is distinct from v_uid then
    raise exception 'Booking not found.' using errcode = 'P0002';
  end if;
  if public.effective_booking_status(v_b.status, v_b.respond_by) not in ('accepted', 'auto_accepted') then
    raise exception 'You can host Open Play once the venue confirms your booking.' using errcode = 'P0001';
  end if;
  if v_b.starts_at <= now() then
    raise exception 'This booking has already started.' using errcode = 'P0001';
  end if;

  perform public.open_play_check_details(p_title, p_max_players, p_price_per_person);
  return public.open_play_insert(p_booking_id, v_uid, p_title, p_max_players, p_price_per_person, p_skill_level, p_description);
end;
$$;

/**
 * An owner hosts Open Play on their own court: books the hours (accepted, no
 * approval, payment not applicable) and opens the session in one step.
 */
create or replace function public.owner_create_open_play(
  p_court_id uuid,
  p_starts_at timestamptz,
  p_hours integer,
  p_title text,
  p_max_players integer,
  p_price_per_person numeric,
  p_skill_level public.skill_level default 'all',
  p_description text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_quote jsonb;
  v_booking uuid;
begin
  if v_uid is null or not public.owns_court(p_court_id) then
    raise exception 'You can host Open Play only on your own courts.' using errcode = '42501';
  end if;
  perform public.open_play_check_details(p_title, p_max_players, p_price_per_person);

  v_quote := public.booking_check(p_court_id, p_starts_at, p_hours);
  begin
    insert into public.bookings (
      court_id, booked_by, starts_at, ends_at, hours, price_breakdown, total_amount,
      status, decided_at, decided_by, payment_method, payment_status, is_open_play
    ) values (
      p_court_id, v_uid, p_starts_at, (v_quote ->> 'ends_at')::timestamptz, p_hours,
      v_quote -> 'breakdown', (v_quote ->> 'total')::numeric,
      'accepted', now(), v_uid, 'pay_at_venue', 'not_applicable', true
    )
    returning id into v_booking;
  exception when exclusion_violation then
    raise exception 'Someone just booked part of that time. Pick another slot.' using errcode = 'P0001';
  end;

  return public.open_play_insert(v_booking, v_uid, p_title, p_max_players, p_price_per_person, p_skill_level, p_description);
end;
$$;

-- ---------------------------------------------------------------------------
-- Joining and leaving
-- ---------------------------------------------------------------------------

-- Lock a session with its booking and venue details for join / leave.
create or replace function public.open_play_lock(p_session_id uuid)
returns table (
  id uuid, host_id uuid, title text, max_players integer, status public.open_play_status,
  starts_at timestamptz, ends_at timestamptz, booking_status public.booking_status, respond_by timestamptz,
  venue_name text, court_name text, venue_public boolean
)
language sql
security definer
set search_path = ''
as $$
  select s.id, s.host_id, s.title, s.max_players, s.status,
         b.starts_at, b.ends_at, b.status, b.respond_by,
         ve.name, c.name, (ve.is_published and not ve.is_suspended)
  from public.open_play_sessions s
  join public.bookings b on b.id = s.booking_id
  join public.courts c on c.id = b.court_id
  join public.venues ve on ve.id = c.venue_id
  where s.id = p_session_id
  for update of s;
$$;

/** Join a session. Race-safe: the session row is locked while counting. */
create or replace function public.join_open_play(p_session_id uuid)
returns public.open_play_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_profile record;
  v_s record;
  v_taken integer;
  v_name text;
  v_when text;
begin
  if v_uid is null then
    raise exception 'Log in to join Open Play.' using errcode = '42501';
  end if;
  select full_name, profile_completed, is_suspended into v_profile from public.profiles where id = v_uid;
  if not found or not v_profile.profile_completed then
    raise exception 'Add your name and mobile number before joining.' using errcode = 'P0001';
  end if;
  if v_profile.is_suspended then
    raise exception 'Your account is suspended, so you can''t join Open Play right now.' using errcode = '42501';
  end if;

  select * into v_s from public.open_play_lock(p_session_id);
  if not found or not v_s.venue_public then
    raise exception 'Session not found.' using errcode = 'P0002';
  end if;
  if v_s.status = 'cancelled' or public.effective_booking_status(v_s.booking_status, v_s.respond_by) not in ('accepted', 'auto_accepted') then
    raise exception 'This session was cancelled.' using errcode = 'P0001';
  end if;
  if v_s.starts_at <= now() or v_s.status = 'completed' then
    raise exception 'This session has already started.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.open_play_participants where session_id = p_session_id and user_id = v_uid and left_at is null) then
    raise exception 'You''re already in this session.' using errcode = 'P0001';
  end if;

  v_taken := public.open_play_taken(p_session_id);
  if v_taken >= v_s.max_players then
    update public.open_play_sessions set status = 'full' where id = p_session_id and status <> 'full';
    raise exception 'Sorry, this session just filled up.' using errcode = 'P0001';
  end if;

  insert into public.open_play_participants (session_id, user_id) values (p_session_id, v_uid);
  v_taken := v_taken + 1;

  v_name := public.first_name(v_profile.full_name);
  v_when := public.booking_time_label(v_s.starts_at, v_s.ends_at);
  perform public.notify(v_s.host_id, 'open_play_joined', v_name || ' joined your Open Play',
    v_name || ' joined "' || v_s.title || '" on ' || v_when || '. '
      || (v_s.max_players - v_taken)::text || ' of ' || v_s.max_players::text || ' spots left.',
    '/open-play/' || p_session_id::text);

  if v_taken >= v_s.max_players then
    update public.open_play_sessions set status = 'full' where id = p_session_id;
    perform public.notify(v_s.host_id, 'open_play_full', 'Your Open Play is full',
      '"' || v_s.title || '" on ' || v_when || ' has all ' || v_s.max_players::text || ' players.',
      '/open-play/' || p_session_id::text);
    return 'full';
  end if;
  return 'open';
end;
$$;

/** Leave a session before it starts. The host can't leave (they cancel the booking instead). */
create or replace function public.leave_open_play(p_session_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_s record;
  v_name text;
begin
  select * into v_s from public.open_play_lock(p_session_id);
  if not found then
    raise exception 'Session not found.' using errcode = 'P0002';
  end if;
  if v_s.host_id = v_uid then
    raise exception 'You''re the host. To stop the session, cancel the booking.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.open_play_participants where session_id = p_session_id and user_id = v_uid and left_at is null) then
    raise exception 'You''re not in this session.' using errcode = 'P0001';
  end if;
  if v_s.status in ('cancelled', 'completed') then
    raise exception 'This session is no longer running.' using errcode = 'P0001';
  end if;
  if v_s.starts_at <= now() then
    raise exception 'This session has already started.' using errcode = 'P0001';
  end if;

  update public.open_play_participants set left_at = now()
    where session_id = p_session_id and user_id = v_uid and left_at is null;
  if v_s.status = 'full' then
    update public.open_play_sessions set status = 'open' where id = p_session_id;
  end if;

  select public.first_name(full_name) into v_name from public.profiles where id = v_uid;
  perform public.notify(v_s.host_id, 'open_play_left', v_name || ' left your Open Play',
    v_name || ' left "' || v_s.title || '" on ' || public.booking_time_label(v_s.starts_at, v_s.ends_at) || '. '
      || (v_s.max_players - public.open_play_taken(p_session_id))::text || ' of ' || v_s.max_players::text || ' spots left.',
    '/open-play/' || p_session_id::text);
end;
$$;

-- ---------------------------------------------------------------------------
-- Cascade: booking cancelled or rejected → session cancelled
-- ---------------------------------------------------------------------------

create or replace function public.bookings_cancel_open_play()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_s record;
  v_place text;
  v_why text;
  v_user uuid;
begin
  if new.status not in ('rejected', 'cancelled_by_player', 'cancelled_by_owner')
     or old.status not in ('pending', 'accepted', 'auto_accepted') then
    return null;
  end if;

  select s.id, s.title, s.host_id into v_s
    from public.open_play_sessions s
    where s.booking_id = new.id and s.status in ('open', 'full')
    for update;
  if not found then
    return null;
  end if;

  update public.open_play_sessions set status = 'cancelled', cancelled_at = now() where id = v_s.id;

  select ve.name || ', ' || c.name into v_place
    from public.courts c join public.venues ve on ve.id = c.venue_id where c.id = new.court_id;
  v_why := case
    when new.status = 'cancelled_by_owner' and new.booked_by <> v_s.host_id then 'The venue cancelled the court booking'
    when new.status = 'cancelled_by_owner' then 'The venue cancelled it'
    when new.status = 'cancelled_by_player' then 'The host cancelled the court booking'
    else 'The court booking was declined'
  end || case when new.cancel_reason is not null then ' (' || public.cancel_reason_label(new.cancel_reason) || ')' else '' end || '.';

  for v_user in
    select p.user_id from public.open_play_participants p
    where p.session_id = v_s.id and p.left_at is null and p.user_id <> v_s.host_id
  loop
    perform public.notify(v_user, 'open_play_cancelled', 'Open Play cancelled',
      '"' || v_s.title || '" at ' || v_place || ' on ' || public.booking_time_label(new.starts_at, new.ends_at)
        || ' is cancelled. ' || v_why,
      '/open-play/' || v_s.id::text, new.id);
  end loop;
  return null;
end;
$$;

create trigger bookings_cancel_open_play
  after update of status on public.bookings
  for each row execute function public.bookings_cancel_open_play();

-- An owner's own Open Play booking needs no booking notifications to themselves.
drop trigger bookings_notify on public.bookings;
create trigger bookings_notify
  after insert or update of status on public.bookings
  for each row
  when (new.payment_status <> 'not_applicable')
  execute function public.bookings_notify();

-- Sessions whose booking has ended. Runs every 10 minutes.
create or replace function public.complete_open_play_sessions()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  update public.open_play_sessions s
    set status = 'completed'
    from public.bookings b
    where b.id = s.booking_id and s.status in ('open', 'full') and b.ends_at <= now();
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

select cron.schedule('complete-open-play', '*/10 * * * *', $$select public.complete_open_play_sessions()$$);

-- ---------------------------------------------------------------------------
-- Reminders: participants too
-- ---------------------------------------------------------------------------

create or replace function public.send_booking_reminders()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  with due as (
    select b.id, b.booked_by, b.starts_at, b.ends_at, ve.name as venue_name, c.name as court_name, ve.contact_number
    from public.bookings b
    join public.courts c on c.id = b.court_id
    join public.venues ve on ve.id = c.venue_id
    where b.starts_at > now()
      and b.starts_at <= now() + interval '2 hours'
      and b.created_at <= b.starts_at - interval '2 hours'
      and public.effective_booking_status(b.status, b.respond_by) in ('accepted', 'auto_accepted')
  ),
  recipients as (
    -- The booker (an owner's own Open Play booking is covered as its host below).
    select d.*, d.booked_by as user_id, '/bookings/' || d.id::text as link, null::text as title
    from due d
    where not exists (
      select 1 from public.bookings b where b.id = d.id and b.payment_status = 'not_applicable'
    )
    union all
    -- Everyone in the booking's Open Play session.
    select d.*, p.user_id, '/open-play/' || s.id::text, s.title
    from due d
    join public.open_play_sessions s on s.booking_id = d.id and s.status in ('open', 'full')
    join public.open_play_participants p on p.session_id = s.id and p.left_at is null
    where p.user_id <> d.booked_by or exists (
      select 1 from public.bookings b where b.id = d.id and b.payment_status = 'not_applicable'
    )
  )
  insert into public.notifications (user_id, type, title, body, link, booking_id)
  select
    r.user_id,
    'booking_reminder',
    'Game today at ' || to_char(r.starts_at at time zone 'Asia/Manila', 'FMHH12 AM'),
    'Reminder: ' || coalesce('Open Play "' || r.title || '" at ', 'your booking at ') || r.venue_name || ', ' || r.court_name
      || ' is on ' || public.booking_time_label(r.starts_at, r.ends_at) || '.'
      || coalesce(' Venue contact: ' || r.contact_number || '.', ''),
    r.link,
    r.id
  from recipients r
  on conflict (booking_id, user_id) where type = 'booking_reminder' do nothing;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- ---------------------------------------------------------------------------
-- Reading sessions (public, through RPCs)
-- ---------------------------------------------------------------------------

/**
 * Upcoming sessions, soonest first. Shows sessions with spots left, plus any
 * the caller hosts or joined (even when full). p_date is a Manila date.
 */
create or replace function public.list_open_play(
  p_date date default null,
  p_venue_id uuid default null,
  p_skill_level public.skill_level default null,
  p_limit integer default 50
)
returns table (
  id uuid,
  title text,
  description text,
  skill_level public.skill_level,
  price_per_person numeric,
  max_players integer,
  taken integer,
  spots_left integer,
  status text,
  starts_at timestamptz,
  ends_at timestamptz,
  court_id uuid,
  court_name text,
  is_indoor boolean,
  venue_id uuid,
  venue_name text,
  venue_slug text,
  barangay text,
  host_first_name text,
  hosted_by_venue boolean,
  is_host boolean,
  is_joined boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select * from (
    select
      s.id,
      s.title,
      s.description,
      s.skill_level,
      s.price_per_person,
      s.max_players,
      t.taken,
      greatest(s.max_players - t.taken, 0) as spots_left,
      case when t.taken >= s.max_players then 'full' else 'open' end as status,
      b.starts_at,
      b.ends_at,
      c.id as court_id,
      c.name as court_name,
      c.is_indoor,
      ve.id as venue_id,
      ve.name as venue_name,
      ve.slug as venue_slug,
      ve.barangay,
      public.first_name(hp.full_name) as host_first_name,
      s.host_id = ve.owner_id as hosted_by_venue,
      coalesce(s.host_id = auth.uid(), false) as is_host,
      exists (
        select 1 from public.open_play_participants p
        where p.session_id = s.id and p.user_id = auth.uid() and p.left_at is null
      ) as is_joined
    from public.open_play_sessions s
    join public.bookings b on b.id = s.booking_id
    join public.courts c on c.id = b.court_id
    join public.venues ve on ve.id = c.venue_id
    join public.profiles hp on hp.id = s.host_id
    cross join lateral (select public.open_play_taken(s.id) as taken) t
    where s.status in ('open', 'full')
      and b.starts_at > now()
      and public.effective_booking_status(b.status, b.respond_by) in ('accepted', 'auto_accepted')
      and ve.is_published and not ve.is_suspended
      and (p_date is null or (b.starts_at at time zone 'Asia/Manila')::date = p_date)
      and (p_venue_id is null or ve.id = p_venue_id)
      and (p_skill_level is null or s.skill_level = p_skill_level or s.skill_level = 'all')
  ) x
  where x.spots_left > 0 or x.is_host or x.is_joined
  order by x.starts_at, x.title
  limit least(greatest(coalesce(p_limit, 50), 1), 100);
$$;

/**
 * One session. state: open | full | started | completed | cancelled.
 * host_mobile is only returned to the host and people who joined; the public
 * sees the host's first name.
 */
create or replace function public.get_open_play(p_session_id uuid)
returns table (
  id uuid,
  title text,
  description text,
  skill_level public.skill_level,
  price_per_person numeric,
  max_players integer,
  taken integer,
  spots_left integer,
  state text,
  starts_at timestamptz,
  ends_at timestamptz,
  booking_id uuid,
  court_id uuid,
  court_name text,
  is_indoor boolean,
  has_lights boolean,
  venue_id uuid,
  venue_name text,
  venue_slug text,
  address text,
  barangay text,
  venue_contact text,
  host_first_name text,
  host_mobile text,
  hosted_by_venue boolean,
  is_host boolean,
  is_joined boolean,
  is_venue_owner boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  return query
  select
    s.id,
    s.title,
    s.description,
    s.skill_level,
    s.price_per_person,
    s.max_players,
    t.taken,
    greatest(s.max_players - t.taken, 0),
    case
      when s.status = 'cancelled'
        or public.effective_booking_status(b.status, b.respond_by) not in ('accepted', 'auto_accepted') then 'cancelled'
      when s.status = 'completed' or b.ends_at <= now() then 'completed'
      when b.starts_at <= now() then 'started'
      when t.taken >= s.max_players then 'full'
      else 'open'
    end,
    b.starts_at,
    b.ends_at,
    b.id,
    c.id,
    c.name,
    c.is_indoor,
    c.has_lights,
    ve.id,
    ve.name,
    ve.slug,
    ve.address,
    ve.barangay,
    ve.contact_number,
    public.first_name(hp.full_name),
    case when s.host_id = v_uid or j.joined or ve.owner_id = v_uid or public.is_admin() then hp.mobile_number end,
    s.host_id = ve.owner_id,
    coalesce(s.host_id = v_uid, false),
    j.joined,
    coalesce(ve.owner_id = v_uid, false)
  from public.open_play_sessions s
  join public.bookings b on b.id = s.booking_id
  join public.courts c on c.id = b.court_id
  join public.venues ve on ve.id = c.venue_id
  join public.profiles hp on hp.id = s.host_id
  cross join lateral (select public.open_play_taken(s.id) as taken) t
  cross join lateral (
    select coalesce(v_uid is not null and exists (
      select 1 from public.open_play_participants p where p.session_id = s.id and p.user_id = v_uid and p.left_at is null
    ), false) as joined
  ) j
  where s.id = p_session_id
    and (
      (ve.is_published and not ve.is_suspended)
      or s.host_id = v_uid
      or ve.owner_id = v_uid
      or public.is_admin()
      or exists (select 1 from public.open_play_participants p where p.session_id = s.id and p.user_id = v_uid)
    );
end;
$$;

/** Who's in a session, for its host, the venue owner and admins (names and mobiles). */
create or replace function public.open_play_roster(p_session_id uuid)
returns table (user_id uuid, full_name text, mobile_number text, joined_at timestamptz, is_host boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_host uuid;
  v_owner uuid;
begin
  select s.host_id, ve.owner_id into v_host, v_owner
    from public.open_play_sessions s
    join public.bookings b on b.id = s.booking_id
    join public.courts c on c.id = b.court_id
    join public.venues ve on ve.id = c.venue_id
    where s.id = p_session_id;
  if not found or not (auth.uid() in (v_host, v_owner) or public.is_admin()) then
    raise exception 'Session not found.' using errcode = 'P0002';
  end if;
  return query
  select p.user_id, pr.full_name, pr.mobile_number, p.joined_at, p.user_id = v_host
  from public.open_play_participants p
  join public.profiles pr on pr.id = p.user_id
  where p.session_id = p_session_id and p.left_at is null
  order by p.user_id = v_host desc, p.joined_at;
end;
$$;

-- ---------------------------------------------------------------------------
-- Weekly calendar: "open_play" cells
-- ---------------------------------------------------------------------------

-- New columns change the return type, so drop and recreate.
drop function public.get_court_week(uuid, date);

/**
 * Every hour of the week for one court (7 × 24 rows). Never exposes who
 * booked; is_mine flags the caller's own.
 *   state: past | closed | pending | open_play | booked | outside | unavailable | available
 *   closed_reason: the closure's reason label when state = closed
 *   open_play_id / spots_left: the session on that hour when state = open_play
 */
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
      when b.status is not null then 'booked'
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
  order by s.slot_start;
end;
$$;

-- Calendars refresh when spots change.
create or replace function public.open_play_broadcast()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_court uuid;
begin
  select b.court_id into v_court
    from public.open_play_sessions s join public.bookings b on b.id = s.booking_id
    where s.id = coalesce(new.session_id, old.session_id);
  begin
    perform realtime.send(jsonb_build_object('court_id', v_court), 'slots_changed', 'court:' || v_court::text, false);
  exception when others then
    null;
  end;
  return null;
end;
$$;

create trigger open_play_participants_broadcast
  after insert or update of left_at on public.open_play_participants
  for each row execute function public.open_play_broadcast();

-- ---------------------------------------------------------------------------
-- RLS: no direct writes; reads for the people involved
-- ---------------------------------------------------------------------------

alter table public.open_play_sessions enable row level security;
alter table public.open_play_participants enable row level security;

create or replace function public.is_open_play_participant(p_session_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.open_play_participants
    where session_id = p_session_id and user_id = auth.uid() and left_at is null
  );
$$;

-- The session's host or the owner of its venue.
create or replace function public.manages_open_play(p_session_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.open_play_sessions s
    join public.bookings b on b.id = s.booking_id
    where s.id = p_session_id and (s.host_id = auth.uid() or public.owns_court(b.court_id))
  );
$$;

create policy "open_play_sessions: host, participant, venue owner or admin"
  on public.open_play_sessions for select
  to authenticated
  using (
    host_id = (select auth.uid())
    or public.is_open_play_participant(id)
    or exists (select 1 from public.bookings b where b.id = booking_id and public.owns_court(b.court_id))
    or (select public.is_admin())
  );

create policy "open_play_participants: self, host, venue owner or admin"
  on public.open_play_participants for select
  to authenticated
  using (user_id = (select auth.uid()) or public.manages_open_play(session_id) or (select public.is_admin()));

revoke all on public.open_play_sessions, public.open_play_participants from anon, authenticated;
grant select on public.open_play_sessions, public.open_play_participants to authenticated;

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------

revoke execute on function
  public.open_play_check_details(text, integer, numeric),
  public.open_play_insert(uuid, uuid, text, integer, numeric, public.skill_level, text),
  public.open_play_lock(uuid),
  public.bookings_cancel_open_play(),
  public.complete_open_play_sessions(),
  public.open_play_broadcast()
from public, anon, authenticated;

revoke execute on function
  public.create_open_play(uuid, text, integer, numeric, public.skill_level, text),
  public.owner_create_open_play(uuid, timestamptz, integer, text, integer, numeric, public.skill_level, text),
  public.join_open_play(uuid),
  public.leave_open_play(uuid),
  public.open_play_roster(uuid),
  public.is_open_play_participant(uuid),
  public.manages_open_play(uuid)
from public, anon;

grant execute on function
  public.create_open_play(uuid, text, integer, numeric, public.skill_level, text),
  public.owner_create_open_play(uuid, timestamptz, integer, text, integer, numeric, public.skill_level, text),
  public.join_open_play(uuid),
  public.leave_open_play(uuid),
  public.open_play_roster(uuid),
  public.is_open_play_participant(uuid),
  public.manages_open_play(uuid)
to authenticated;

grant execute on function
  public.list_open_play(date, uuid, public.skill_level, integer),
  public.get_open_play(uuid),
  public.get_court_week(uuid, date),
  public.open_play_taken(uuid),
  public.first_name(text),
  public.skill_level_label(public.skill_level)
to anon, authenticated;
