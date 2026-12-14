-- The court calendar also names reservations taken outside the app, by first
-- word, the same as app bookings. Signed-in users only, as before.

create or replace function public.get_court_week_names(p_court_id uuid, p_week_start date)
returns table (slot_start timestamptz, first_name text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_from timestamptz := p_week_start::timestamp at time zone 'Asia/Manila';
begin
  if auth.uid() is null then
    raise exception 'Log in to see who booked.' using errcode = '42501';
  end if;
  if not (public.court_is_public(p_court_id) or public.owns_court(p_court_id) or public.is_admin()) then
    raise exception 'Court not found.' using errcode = 'P0002';
  end if;

  return query
  with held as (
    -- Confirmed only: a request still waiting stays "Held".
    select b.during, p.full_name
    from public.bookings b
    join public.profiles p on p.id = b.booked_by
    where b.court_id = p_court_id
      and b.status in ('pending', 'accepted', 'auto_accepted')
      and public.effective_booking_status(b.status, b.respond_by) <> 'pending'
    union all
    select er.during, er.name
    from public.external_reservations er
    where er.court_id = p_court_id
  )
  select h.slot, public.first_name(held.full_name)
  from generate_series(v_from, v_from + interval '167 hours', interval '1 hour') as h(slot)
  join held on held.during && tstzrange(h.slot, h.slot + interval '1 hour', '[)')
  order by h.slot;
end;
$$;
