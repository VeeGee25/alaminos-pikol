-- Phase 4: search for courts free for a whole time range.

/**
 * Courts free for p_hours hours starting at p_start_hour on p_date (Manila).
 * The range may cross midnight. Applies the same rules as create_booking:
 * published, active, not suspended; every hour open and priced; within
 * bookable_until; no live booking overlapping. Returns the total price for the
 * range (sum of hourly rates). A range that has already started returns nothing.
 */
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
  order by q.sum_rate, v.name, c.name;
end;
$$;

grant execute on function
  public.search_available_courts(date, integer, integer, boolean, boolean, numeric, uuid)
to anon, authenticated;
