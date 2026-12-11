-- Phase 10: admin panel.
--   * admin_list_users: search users with their email, role, suspension and
--     booking record (email lives in auth.users, so this is an RPC)
--   * admin_booking_stats: bookings per venue per week (Manila weeks, Monday
--     first), with hours, cancellations, no-shows and paid amounts
--   * admin_set_venue_suspended takes an optional note and notifies the owner
--     when a venue is suspended or restored
--   * admin_set_user_role refuses to make an owner a player while they still
--     own venues

-- New values can't be used in this transaction, only inside function bodies
-- that run later.
alter type public.notification_type add value if not exists 'venue_suspended';
alter type public.notification_type add value if not exists 'venue_restored';

-- ---------------------------------------------------------------------------
-- Users
-- ---------------------------------------------------------------------------

/**
 * One page of users, newest first. p_search matches name, email or mobile
 * (case-insensitive substring). total_count is the number of matches before
 * paging.
 */
create or replace function public.admin_list_users(
  p_search text default null,
  p_role public.user_role default null,
  p_suspended boolean default null,
  p_limit integer default 50,
  p_offset integer default 0
)
returns table (
  id uuid,
  full_name text,
  email text,
  mobile_number text,
  role public.user_role,
  is_suspended boolean,
  created_at timestamptz,
  last_sign_in_at timestamptz,
  booking_count bigint,
  no_show_count bigint,
  venue_count bigint,
  total_count bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_pattern text;
begin
  if not public.is_admin() then
    raise exception 'Only admins can list users' using errcode = '42501';
  end if;

  if coalesce(trim(p_search), '') <> '' then
    -- Treat % and _ in the search as plain characters.
    v_pattern := '%' || replace(replace(replace(trim(p_search), '\', '\\'), '%', '\%'), '_', '\_') || '%';
  end if;

  return query
  with matched as (
    select p.id, p.full_name, u.email::text as email, p.mobile_number, p.role, p.is_suspended, p.created_at,
           u.last_sign_in_at
    from public.profiles p
    join auth.users u on u.id = p.id
    where (p_role is null or p.role = p_role)
      and (p_suspended is null or p.is_suspended = p_suspended)
      and (
        v_pattern is null
        or p.full_name ilike v_pattern
        or u.email ilike v_pattern
        or p.mobile_number ilike v_pattern
      )
  ),
  paged as (
    select m.*, count(*) over () as total_count
    from matched m
    order by m.created_at desc, m.id
    limit greatest(least(coalesce(p_limit, 50), 200), 1)
    offset greatest(coalesce(p_offset, 0), 0)
  )
  select
    pg.id, pg.full_name, pg.email, pg.mobile_number, pg.role, pg.is_suspended, pg.created_at, pg.last_sign_in_at,
    (select count(*) from public.bookings b where b.booked_by = pg.id),
    (select count(*) from public.bookings b where b.booked_by = pg.id and b.is_no_show),
    (select count(*) from public.venues v where v.owner_id = pg.id),
    pg.total_count
  from paged pg
  order by pg.created_at desc, pg.id;
end;
$$;

-- Same checks as before, plus: an owner with venues can't become a player.
create or replace function public.admin_set_user_role(p_user_id uuid, p_role public.user_role)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Only admins can change roles' using errcode = '42501';
  end if;
  if p_user_id = auth.uid() then
    raise exception 'Admins cannot change their own role' using errcode = '42501';
  end if;
  if p_role = 'player' and exists (select 1 from public.venues where owner_id = p_user_id) then
    raise exception 'This user still owns venues. Suspend the venues instead of removing the owner role.'
      using errcode = 'P0001';
  end if;
  update public.profiles set role = p_role where id = p_user_id;
  if not found then
    raise exception 'User not found' using errcode = 'P0002';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Venues
-- ---------------------------------------------------------------------------

-- The note is new, so the argument list changes: drop and recreate.
drop function public.admin_set_venue_suspended(uuid, boolean);

/**
 * Suspend or restore a venue. A suspended venue disappears from search, the
 * map and its public pages, and takes no new bookings. Bookings already made
 * stay; the owner can still cancel them. The owner is notified, with the
 * admin's note when there is one. Setting the current value again does nothing.
 */
create or replace function public.admin_set_venue_suspended(
  p_venue_id uuid,
  p_suspended boolean,
  p_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_venue record;
  v_note text := nullif(trim(coalesce(p_note, '')), '');
begin
  if not public.is_admin() then
    raise exception 'Only admins can suspend venues' using errcode = '42501';
  end if;
  if v_note is not null and char_length(v_note) > 500 then
    raise exception 'Keep the note under 500 characters.' using errcode = '22023';
  end if;

  select id, owner_id, name, is_suspended into v_venue from public.venues where id = p_venue_id for update;
  if not found then
    raise exception 'Venue not found' using errcode = 'P0002';
  end if;
  if v_venue.is_suspended = p_suspended then
    return;
  end if;

  update public.venues set is_suspended = p_suspended where id = p_venue_id;

  if p_suspended then
    perform public.notify(
      v_venue.owner_id,
      'venue_suspended',
      'Venue suspended: ' || v_venue.name,
      v_venue.name || ' is hidden from players and can''t take new bookings. Existing bookings stay.'
        || coalesce(' Note from the admin: ' || v_note, ''),
      '/owner/venues/' || v_venue.id
    );
  else
    perform public.notify(
      v_venue.owner_id,
      'venue_restored',
      'Venue restored: ' || v_venue.name,
      v_venue.name || ' is visible to players again'
        || case when exists (select 1 from public.venues where id = p_venue_id and is_published)
             then '.' else ' once you publish it.' end
        || coalesce(' Note from the admin: ' || v_note, ''),
      '/owner/venues/' || v_venue.id
    );
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Stats
-- ---------------------------------------------------------------------------

/**
 * Bookings per venue per week for the last p_weeks Manila weeks (Monday
 * first), the current week included. Weeks with no bookings at a venue have
 * no row. A booking belongs to the week it starts in.
 *   bookings / hours: pending and confirmed bookings (Open Play hosts included)
 *   cancelled: cancelled by either side, or rejected
 *   no_shows: bookings marked no-show
 *   paid_amount: total of bookings whose payment is confirmed
 */
create or replace function public.admin_booking_stats(p_weeks integer default 8)
returns table (
  venue_id uuid,
  venue_name text,
  week_start date,
  bookings bigint,
  hours bigint,
  cancelled bigint,
  no_shows bigint,
  paid_amount numeric
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_weeks integer := greatest(least(coalesce(p_weeks, 8), 26), 1);
  v_first date := date_trunc('week', now() at time zone 'Asia/Manila')::date - 7 * (v_weeks - 1);
  v_from timestamptz := v_first::timestamp at time zone 'Asia/Manila';
  v_to timestamptz := (v_first + 7 * v_weeks)::timestamp at time zone 'Asia/Manila';
begin
  if not public.is_admin() then
    raise exception 'Only admins can view stats' using errcode = '42501';
  end if;

  return query
  select
    v.id,
    v.name,
    date_trunc('week', b.starts_at at time zone 'Asia/Manila')::date as wk,
    count(*) filter (where b.status in ('pending', 'accepted', 'auto_accepted')),
    coalesce(sum(b.hours) filter (where b.status in ('pending', 'accepted', 'auto_accepted')), 0)::bigint,
    count(*) filter (where b.status in ('rejected', 'cancelled_by_player', 'cancelled_by_owner')),
    count(*) filter (where b.is_no_show),
    coalesce(sum(b.total_amount) filter (where b.payment_status = 'paid'), 0)
  from public.bookings b
  join public.courts c on c.id = b.court_id
  join public.venues v on v.id = c.venue_id
  where b.starts_at >= v_from and b.starts_at < v_to
  group by v.id, v.name, wk
  order by wk, v.name;
end;
$$;

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------

revoke execute on function
  public.admin_list_users(text, public.user_role, boolean, integer, integer),
  public.admin_set_venue_suspended(uuid, boolean, text),
  public.admin_booking_stats(integer)
from public, anon;

grant execute on function
  public.admin_list_users(text, public.user_role, boolean, integer, integer),
  public.admin_set_venue_suspended(uuid, boolean, text),
  public.admin_booking_stats(integer)
to authenticated;
