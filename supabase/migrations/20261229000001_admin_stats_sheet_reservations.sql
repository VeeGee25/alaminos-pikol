-- Reports count reservations imported from Google Sheets, as owners' screens do.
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
  from (
    select court_id, starts_at, hours::bigint as hours, status::text as status, is_no_show,
      payment_status::text as payment_status, total_amount
    from public.bookings
    union all
    -- Imported reservations count as booked, but never as confirmed payment.
    select court_id, starts_at, (extract(epoch from ends_at - starts_at) / 3600)::bigint,
      'accepted', false, null, total_amount
    from public.external_reservations
  ) b
  join public.courts c on c.id = b.court_id
  join public.venues v on v.id = c.venue_id
  where b.starts_at >= v_from and b.starts_at < v_to
  group by v.id, v.name, wk
  order by wk, v.name;
end;
$$;
