-- Search: every wanted court's hours in one call, instead of a week per court.

/**
 * get_court_week rows for several courts, limited to p_from..p_to (Manila dates).
 * One row per court, so the API's row limit isn't reached.
 */
create or replace function public.get_courts_days(p_court_ids uuid[], p_from date, p_to date)
returns table (court_id uuid, cells jsonb)
language sql
stable
set search_path = ''
as $$
  select c.id, jsonb_agg(to_jsonb(w) order by w.slot_start)
    from unnest(p_court_ids) as c(id)
   cross join (
     select distinct date_trunc('week', d)::date as week_start
       from generate_series(p_from::timestamp, p_to::timestamp, interval '1 day') as d
   ) weeks
   cross join lateral public.get_court_week(c.id, weeks.week_start) w
   where w.day between p_from and p_to
   group by c.id;
$$;

grant execute on function public.get_courts_days(uuid[], date, date) to anon, authenticated;
