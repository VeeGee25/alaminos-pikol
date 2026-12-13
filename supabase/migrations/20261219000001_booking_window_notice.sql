-- "New dates open" notices. When a court's bookable_until moves the venue's
-- booking window into a month that had no open dates before, every player is
-- told: "<venue> just opened the booking for the month(s) of <months>."
--   * Only live venues (published, not suspended or deleted) and active courts.
--   * Venue-wide: opening several courts at once sends one notice, because
--     after the first court the month is already open.
--   * No notice for extending further into a month that's already open.

alter type public.notification_type add value if not exists 'booking_window_opened';

/** "January", "January and February", "January, February and March"; the year is added outside the current one. */
create or replace function public.month_list_label(p_months date[])
returns text
language sql
stable
set search_path = ''
as $$
  with named as (
    select
      m,
      to_char(m, 'FMMonth')
        || case when extract(year from m) <> extract(year from (now() at time zone 'Asia/Manila'))
             then ' ' || extract(year from m)::int::text else '' end as label,
      row_number() over (order by m) as n,
      count(*) over () as total
    from unnest(p_months) as m
  )
  select string_agg(
    case when n = 1 then '' when n = total then ' and ' else ', ' end || label, '' order by m)
  from named;
$$;

/**
 * Statement-level, so a venue-wide update (every court in one statement) is
 * judged once: the venue's window before the statement (its other active
 * courts plus the changed courts' old dates) against after it.
 */
create or replace function public.courts_notify_window_opened()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v record;
  v_yesterday date := (now() at time zone 'Asia/Manila')::date - 1;
  v_from date;
  v_had_window boolean;
  v_months date[];
  v_label text;
begin
  for v in
    with changed as (
      select n.venue_id
      from new_courts n join old_courts o on o.id = n.id
      where n.bookable_until is distinct from o.bookable_until
      group by n.venue_id
    )
    select
      ve.id, ve.name, ve.slug,
      -- Before: untouched active courts, plus the changed courts as they were.
      greatest(
        (select max(c.bookable_until) from public.courts c
          where c.venue_id = ve.id and c.is_active and c.id not in (select id from new_courts)),
        (select max(o.bookable_until) from old_courts o where o.venue_id = ve.id and o.is_active)
      ) as prev_until,
      (select max(c.bookable_until) from public.courts c where c.venue_id = ve.id and c.is_active) as new_until
    from changed ch
    join public.venues ve on ve.id = ch.venue_id
    where ve.is_published and not ve.is_suspended and ve.deleted_at is null
  loop
    continue when v.new_until is null or (v.prev_until is not null and v.new_until <= v.prev_until);

    v_had_window := v.prev_until is not null and v.prev_until > v_yesterday;
    v_from := greatest(coalesce(v.prev_until, v_yesterday), v_yesterday);
    -- Months with no open dates before. With no window at all, the current month counts too.
    select array_agg(m::date order by m) into v_months
      from generate_series(date_trunc('month', v_from + 1), date_trunc('month', v.new_until), interval '1 month') as m
      where m::date > v_from or not v_had_window;
    continue when v_months is null;

    v_label := public.month_list_label(v_months);
    insert into public.notifications (user_id, type, title, body, link)
    select
      p.id,
      'booking_window_opened',
      left(v.name || ' opened new dates', 200),
      left(v.name || ' just opened the booking for the month'
        || case when cardinality(v_months) > 1 then 's' else '' end || ' of ' || v_label || '.', 1000),
      '/venues/' || v.slug
    from public.profiles p
    where p.role = 'player' and p.deleted_at is null and not p.is_suspended;
  end loop;
  return null;
end;
$$;

-- Transition tables can't be combined with "update of <column>", so the
-- function itself skips rows whose bookable_until didn't change.
create trigger courts_notify_window_opened
  after update on public.courts
  referencing old table as old_courts new table as new_courts
  for each statement execute function public.courts_notify_window_opened();

revoke execute on function public.courts_notify_window_opened() from public, anon, authenticated;
