-- Open Play: hosts can manage a session.
--   * update_open_play: edit the details. Players are told when the price changes.
--   * set_open_play_closed: stop (or reopen) new joins while keeping the court.
--   * remove_open_play_player: the host removes someone, who can't rejoin.
--   * list_open_play puts the viewer's own sessions first, so the row limit
--     never drops them.

alter type public.notification_type add value if not exists 'open_play_updated';
alter type public.notification_type add value if not exists 'open_play_removed';

alter table public.open_play_sessions add column closed_at timestamptz;
alter table public.open_play_participants add column removed_at timestamptz;

-- The caller's own running, not-yet-started session, locked.
create or replace function public.open_play_lock_for_host(p_session_id uuid)
returns table (
  id uuid, host_id uuid, title text, max_players integer, price_per_person numeric,
  starts_at timestamptz, ends_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_s record;
begin
  select * into v_s from public.open_play_lock(p_session_id) l;
  if not found or v_uid is null or v_s.host_id is distinct from v_uid then
    raise exception 'Session not found.' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.profiles p where p.id = v_uid and p.is_suspended) then
    raise exception 'Your account is suspended, so you can''t change Open Play right now.' using errcode = '42501';
  end if;
  if v_s.status in ('cancelled', 'completed')
    or public.effective_booking_status(v_s.booking_status, v_s.respond_by) not in ('accepted', 'auto_accepted') then
    raise exception 'This session is no longer running.' using errcode = 'P0001';
  end if;
  if v_s.starts_at <= now() then
    raise exception 'This session has already started.' using errcode = 'P0001';
  end if;
  return query
  select s.id, s.host_id, s.title, s.max_players, s.price_per_person, v_s.starts_at, v_s.ends_at
  from public.open_play_sessions s where s.id = p_session_id;
end;
$$;

create or replace function public.update_open_play(
  p_session_id uuid,
  p_title text,
  p_max_players integer,
  p_price_per_person numeric,
  p_skill_level public.skill_level default 'all',
  p_description text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_s record;
  v_taken integer;
  v_desc text := nullif(btrim(coalesce(p_description, '')), '');
  v_price numeric;
  v_user uuid;
begin
  select * into v_s from public.open_play_lock_for_host(p_session_id);
  perform public.open_play_check_details(p_title, p_max_players, p_price_per_person);
  if v_desc is not null and char_length(v_desc) > 1000 then
    raise exception 'Keep the description under 1,000 characters.' using errcode = 'P0001';
  end if;
  v_taken := public.open_play_taken(p_session_id);
  if p_max_players < v_taken then
    raise exception '% people are already in, so max players can''t be lower than that.', v_taken using errcode = 'P0001';
  end if;
  v_price := round(p_price_per_person, 2);

  update public.open_play_sessions set
    title = btrim(p_title),
    description = v_desc,
    max_players = p_max_players,
    price_per_person = v_price,
    skill_level = coalesce(p_skill_level, 'all'),
    status = case when v_taken >= p_max_players then 'full' else 'open' end::public.open_play_status
  where id = p_session_id;

  if v_price <> v_s.price_per_person then
    for v_user in
      select p.user_id from public.open_play_participants p
      where p.session_id = p_session_id and p.left_at is null and p.user_id <> v_s.host_id
    loop
      perform public.notify(v_user, 'open_play_updated', 'Open Play price changed',
        '"' || btrim(p_title) || '" on ' || public.booking_time_label(v_s.starts_at, v_s.ends_at)
          || ' is now ' || case when v_price = 0 then 'free.' else '₱' || trim_scale(v_price)::text || ' each.' end,
        '/open-play/' || p_session_id::text);
    end loop;
  end if;
end;
$$;

create or replace function public.set_open_play_closed(p_session_id uuid, p_closed boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform 1 from public.open_play_lock_for_host(p_session_id);
  update public.open_play_sessions
    set closed_at = case when p_closed then coalesce(closed_at, now()) end
    where id = p_session_id;
end;
$$;

create or replace function public.remove_open_play_player(p_session_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_s record;
begin
  select * into v_s from public.open_play_lock_for_host(p_session_id);
  if p_user_id = v_s.host_id then
    raise exception 'The host can''t be removed.' using errcode = 'P0001';
  end if;
  update public.open_play_participants set left_at = now(), removed_at = now()
    where session_id = p_session_id and user_id = p_user_id and left_at is null;
  if not found then
    raise exception 'That player isn''t in this session.' using errcode = 'P0001';
  end if;
  update public.open_play_sessions set status = 'open' where id = p_session_id and status = 'full';
  perform public.notify(p_user_id, 'open_play_removed', 'Removed from Open Play',
    'The host removed you from "' || v_s.title || '" on ' || public.booking_time_label(v_s.starts_at, v_s.ends_at) || '.',
    '/open-play/' || p_session_id::text);
end;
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

  if exists (select 1 from public.open_play_participants where session_id = p_session_id and user_id = v_uid and removed_at is not null) then
    raise exception 'The host removed you from this session.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.open_play_sessions where id = p_session_id and closed_at is not null) then
    raise exception 'The host closed this session to new players.' using errcode = 'P0001';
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
      case when s.closed_at is not null then 'closed' when t.taken >= s.max_players then 'full' else 'open' end as status,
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
  where (x.spots_left > 0 and x.status <> 'closed') or x.is_host or x.is_joined
  order by (x.is_host or x.is_joined) desc, x.starts_at, x.title
  limit least(greatest(coalesce(p_limit, 50), 1), 100);
$$;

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
      when s.closed_at is not null then 'closed'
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

-- A closed session shows as full on the calendar.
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
    select ops.id, case when ops.closed_at is not null then 0 else greatest(ops.max_players - public.open_play_taken(ops.id), 0) end as spots_left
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

revoke execute on function public.open_play_lock_for_host(uuid) from public, anon, authenticated;
revoke execute on function
  public.update_open_play(uuid, text, integer, numeric, public.skill_level, text),
  public.set_open_play_closed(uuid, boolean),
  public.remove_open_play_player(uuid, uuid)
  from public, anon;
grant execute on function
  public.update_open_play(uuid, text, integer, numeric, public.skill_level, text),
  public.set_open_play_closed(uuid, boolean),
  public.remove_open_play_player(uuid, uuid)
  to authenticated;
