-- A player can put a custom name on a booking (a team, a group, a friend).
-- It's what the booking calendar shows; without one, the first name as before.

alter table public.bookings
  add column display_name text
  check (display_name is null or (display_name = btrim(display_name) and char_length(display_name) between 1 and 40));

-- A new argument means a new signature: replace the old function.
drop function public.create_booking(uuid, timestamptz, integer, public.payment_method);

create function public.create_booking(
  p_court_id uuid,
  p_starts_at timestamptz,
  p_hours integer,
  p_payment_method public.payment_method,
  p_display_name text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_profile record;
  v_quote jsonb;
  v_status public.booking_status;
  v_id uuid;
  v_name text := nullif(regexp_replace(btrim(coalesce(p_display_name, '')), '\s+', ' ', 'g'), '');
begin
  if v_uid is null then
    raise exception 'Log in to book a court.' using errcode = '42501';
  end if;
  select profile_completed, is_suspended into v_profile from public.profiles where id = v_uid;
  if not found or not v_profile.profile_completed then
    raise exception 'Add your name and mobile number before booking.' using errcode = 'P0001';
  end if;
  if v_profile.is_suspended then
    raise exception 'Your account is suspended, so you can''t book right now.' using errcode = '42501';
  end if;
  if p_payment_method is null then
    raise exception 'Choose how you''ll pay.' using errcode = 'P0001';
  end if;
  if char_length(v_name) > 40 then
    raise exception 'Keep the name under 40 characters.' using errcode = 'P0001';
  end if;

  v_quote := public.booking_check(p_court_id, p_starts_at, p_hours);
  v_status := public.booking_initial_status(p_starts_at, now());

  begin
    insert into public.bookings (
      court_id, booked_by, starts_at, ends_at, hours, price_breakdown, total_amount,
      status, respond_by, decided_at, payment_method, display_name
    ) values (
      p_court_id, v_uid, p_starts_at, (v_quote ->> 'ends_at')::timestamptz, p_hours,
      v_quote -> 'breakdown', (v_quote ->> 'total')::numeric,
      v_status,
      case when v_status = 'pending' then now() + interval '5 minutes' end,
      case when v_status = 'auto_accepted' then now() end,
      p_payment_method, v_name
    )
    returning id into v_id;
  exception when exclusion_violation then
    raise exception 'Someone just booked part of that time. Pick another slot.' using errcode = 'P0001';
  end;

  return v_id;
end;
$$;

revoke execute on function public.create_booking(uuid, timestamptz, integer, public.payment_method, text) from public, anon;
grant execute on function public.create_booking(uuid, timestamptz, integer, public.payment_method, text) to authenticated;

-- The calendar shows the custom name when there is one.
create or replace function public.get_court_week_names(p_court_id uuid, p_week_start date)
returns table (slot_start timestamptz, name text)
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
    select b.during, coalesce(b.display_name, public.first_name(p.full_name)) as label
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
  select h.slot, held.label
  from generate_series(v_from, v_from + interval '167 hours', interval '1 hour') as h(slot)
  join held on held.during && tstzrange(h.slot, h.slot + interval '1 hour', '[)')
  order by h.slot;
end;
$$;
