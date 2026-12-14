-- Signed-in users see who holds each booked hour, by first name only.
-- Kept apart from get_court_week, which anyone can call and never names people.
-- Reservations taken outside the app are left out: those people never signed up.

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
  select h.slot, public.first_name(p.full_name)
  from generate_series(v_from, v_from + interval '167 hours', interval '1 hour') as h(slot)
  join public.bookings b
    on b.court_id = p_court_id
    and b.during && tstzrange(h.slot, h.slot + interval '1 hour', '[)')
    -- Confirmed only: a request still waiting stays "Held".
    and b.status in ('pending', 'accepted', 'auto_accepted')
    and public.effective_booking_status(b.status, b.respond_by) <> 'pending'
  join public.profiles p on p.id = b.booked_by
  order by h.slot;
end;
$$;

revoke execute on function public.get_court_week_names(uuid, date) from public, anon;
grant execute on function public.get_court_week_names(uuid, date) to authenticated;
