-- Venue-wide schedule. Owners set opening hours, rates and the booking window
-- once for the whole venue; every court follows it. Storage stays per court
-- (bookings, search and the calendar read court_open_hours / court_rate_rules /
-- courts.bookable_until), so the venue schedule is written to every court and
-- a new court copies it from its siblings.

/** Replace the hours and rates of every court at a venue in one transaction. */
create or replace function public.set_venue_schedule(p_venue_id uuid, p_hours jsonb, p_rates jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_court record;
  v_count integer := 0;
begin
  if not (public.owns_venue(p_venue_id) or public.is_admin()) then
    raise exception 'You can only edit your own venues' using errcode = '42501';
  end if;

  for v_court in
    select id, name from public.courts where venue_id = p_venue_id order by created_at, id for update
  loop
    begin
      perform public.set_court_schedule(v_court.id, p_hours, p_rates);
    exception
      when check_violation then
        raise exception 'Every open hour needs a rate while courts are active. Add a rate or close those hours.'
          using errcode = '23514';
    end;
    v_count := v_count + 1;
  end loop;

  if v_count = 0 then
    raise exception 'Add a court before setting hours and rates.' using errcode = '22023';
  end if;
  return v_count;
end;
$$;

revoke execute on function public.set_venue_schedule(uuid, jsonb, jsonb) from public, anon;
grant execute on function public.set_venue_schedule(uuid, jsonb, jsonb) to authenticated;

-- A new court takes the venue's booking window ...
create or replace function public.courts_inherit_window()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.bookable_until is null then
    select max(c.bookable_until) into new.bookable_until
    from public.courts c where c.venue_id = new.venue_id;
  end if;
  return new;
end;
$$;

create trigger courts_inherit_window
  before insert on public.courts
  for each row execute function public.courts_inherit_window();

-- ... and its hours and rates, from the venue's first court (an active one if
-- there is one). If that court is active, the new court goes live with it.
create or replace function public.courts_inherit_schedule()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_source record;
begin
  select c.id, c.is_active into v_source
  from public.courts c
  where c.venue_id = new.venue_id and c.id <> new.id
    and exists (select 1 from public.court_open_hours h where h.court_id = c.id)
  order by c.is_active desc, c.created_at, c.id
  limit 1;

  if v_source.id is null
     or exists (select 1 from public.court_open_hours where court_id = new.id)
     or exists (select 1 from public.court_rate_rules where court_id = new.id) then
    return null;
  end if;

  insert into public.court_open_hours (court_id, weekday, start_time, end_time)
  select new.id, weekday, start_time, end_time from public.court_open_hours where court_id = v_source.id;

  insert into public.court_rate_rules (court_id, weekday, start_time, end_time, hourly_rate, label)
  select new.id, weekday, start_time, end_time, hourly_rate, label
  from public.court_rate_rules where court_id = v_source.id;

  if v_source.is_active and not new.is_active and public.court_activation_problem(new.id) is null then
    update public.courts set is_active = true where id = new.id;
  end if;
  return null;
end;
$$;

create trigger courts_inherit_schedule
  after insert on public.courts
  for each row execute function public.courts_inherit_schedule();

revoke execute on function public.courts_inherit_window() from public, anon, authenticated;
revoke execute on function public.courts_inherit_schedule() from public, anon, authenticated;
