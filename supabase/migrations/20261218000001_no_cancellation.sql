-- "No cancellation" policy: cancellation_cutoff_hours = -1. Players can't
-- cancel a confirmed booking in the app; a request the venue hasn't answered
-- yet can still be withdrawn before it starts.

alter table public.venues drop constraint venues_cancellation_cutoff_hours_check;
alter table public.venues add constraint venues_cancellation_cutoff_hours_check
  check (cancellation_cutoff_hours = -1 or cancellation_cutoff_hours between 0 and 168);

comment on column public.venues.cancellation_cutoff_hours is
  'Hours before start that players can still cancel a confirmed booking; -1 = no cancellation.';

create or replace function public.player_cancel_booking(p_booking_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_b record;
  v_status public.booking_status;
begin
  select b.id, b.booked_by, b.status, b.respond_by, b.starts_at, v.cancellation_cutoff_hours, v.contact_number
    into v_b
    from public.bookings b
    join public.courts c on c.id = b.court_id
    join public.venues v on v.id = c.venue_id
    where b.id = p_booking_id
    for update of b;
  if not found or v_b.booked_by is distinct from v_uid then
    raise exception 'Booking not found.' using errcode = 'P0002';
  end if;

  v_status := public.effective_booking_status(v_b.status, v_b.respond_by);
  if v_status not in ('pending', 'accepted', 'auto_accepted') then
    raise exception 'This booking is already cancelled or declined.' using errcode = 'P0001';
  end if;
  if v_b.starts_at <= now() then
    raise exception 'This booking has already started.' using errcode = 'P0001';
  end if;
  if v_status <> 'pending' and v_b.cancellation_cutoff_hours = -1 then
    raise exception 'This venue doesn''t allow cancellations. Please contact the venue.' using errcode = 'P0001';
  end if;
  if v_status <> 'pending' and now() > v_b.starts_at - make_interval(hours => v_b.cancellation_cutoff_hours) then
    raise exception 'It''s too late to cancel in the app. Please contact the venue.' using errcode = 'P0001';
  end if;

  update public.bookings
    set status = 'cancelled_by_player', cancelled_at = now()
    where id = p_booking_id;
end;
$$;
