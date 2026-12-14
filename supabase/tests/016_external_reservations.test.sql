-- Reservations taken outside the app: overlaps, availability and privacy.
begin;
create extension if not exists pgtap with schema extensions;

select plan(17);

-- ---------------------------------------------------------------- fixtures
insert into auth.users (id, email, raw_user_meta_data) values
  ('a1600000-0000-0000-0000-000000000001', 'owner-x@example.com', '{"full_name":"Owner X"}'),
  ('a1600000-0000-0000-0000-000000000002', 'owner-y@example.com', '{"full_name":"Owner Y"}'),
  ('a1600000-0000-0000-0000-000000000003', 'px@example.com', '{"full_name":"Player X"}');
update public.profiles set role = 'owner', mobile_number = '+639170000161' where id = 'a1600000-0000-0000-0000-000000000001';
update public.profiles set role = 'owner', mobile_number = '+639170000162' where id = 'a1600000-0000-0000-0000-000000000002';
update public.profiles set mobile_number = '+639170000163' where id = 'a1600000-0000-0000-0000-000000000003';

insert into public.venues (id, owner_id, name, slug, address, barangay, lat, lng) values
  ('b1600000-0000-0000-0000-000000000001', 'a1600000-0000-0000-0000-000000000001',
   'Sheet Courts', 'sheet-courts-16', 'Poblacion, Alaminos City', 'Poblacion', 16.15, 119.98);
insert into public.courts (id, venue_id, name, bookable_until) values
  ('c1600000-0000-0000-0000-000000000001', 'b1600000-0000-0000-0000-000000000001', 'S1', current_date + 60);
insert into public.court_open_hours (court_id, weekday, start_time, end_time)
select 'c1600000-0000-0000-0000-000000000001', d, '00:00'::time, '24:00'::time from generate_series(0, 6) d;
insert into public.court_rate_rules (court_id, weekday, start_time, end_time, hourly_rate)
select 'c1600000-0000-0000-0000-000000000001', d, '00:00'::time, '24:00'::time, 200 from generate_series(0, 6) d;
update public.courts set is_active = true where venue_id = 'b1600000-0000-0000-0000-000000000001';
update public.venues set is_published = true where id = 'b1600000-0000-0000-0000-000000000001';

-- Hours from now, on the hour.
create function pg_temp.h(p_hours integer) returns timestamptz language sql as $$
  select date_trunc('hour', now()) + make_interval(hours => p_hours);
$$;
create function pg_temp.act_as(p_uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.reserve(p_from integer, p_to integer) returns void language sql as $$
  insert into public.external_reservations (court_id, starts_at, ends_at, name)
  values ('c1600000-0000-0000-0000-000000000001', pg_temp.h(p_from), pg_temp.h(p_to), 'Walk In');
$$;
-- The calendar state of the hour starting p_hours from now.
create function pg_temp.state_at(p_hours integer) returns text language sql as $$
  select state from public.get_court_week(
    'c1600000-0000-0000-0000-000000000001', (pg_temp.h(p_hours) at time zone 'Asia/Manila')::date)
  where slot_start = pg_temp.h(p_hours);
$$;
create function pg_temp.found(p_hours integer) returns bigint language sql as $$
  select count(*) from public.search_available_courts(
    (pg_temp.h(p_hours) at time zone 'Asia/Manila')::date,
    extract(hour from pg_temp.h(p_hours) at time zone 'Asia/Manila')::integer, 1,
    p_venue_id => 'b1600000-0000-0000-0000-000000000001');
$$;

select lives_ok($$select pg_temp.reserve(48, 50)$$, 'an outside reservation is saved');
select throws_ok($$select pg_temp.reserve(49, 51)$$, '23P01', null, 'two outside reservations cannot overlap');

-- ---------------------------------------------------------------- it takes the slot
set local role authenticated;
select pg_temp.act_as('a1600000-0000-0000-0000-000000000003');

select is(pg_temp.state_at(48), 'booked', 'the calendar shows the first hour as booked');
select is(pg_temp.state_at(49), 'booked', 'and the second');
select is(pg_temp.state_at(50), 'available', 'the hour after it stays free');
select is(pg_temp.found(48), 0::bigint, 'search leaves the court out');
select is(pg_temp.found(50), 1::bigint, 'search still finds it for a free hour');
select throws_ok(
  $$select public.quote_booking('c1600000-0000-0000-0000-000000000001', pg_temp.h(49), 1)$$,
  'P0001', 'Part of that time is already taken. Pick another slot.', 'no quote for a reserved hour');
select throws_ok(
  $$select public.create_booking('c1600000-0000-0000-0000-000000000001', pg_temp.h(47), 2, 'pay_at_venue')$$,
  'P0001', 'Part of that time is already taken. Pick another slot.', 'a player cannot book over it');
select lives_ok(
  $$select public.create_booking('c1600000-0000-0000-0000-000000000001', pg_temp.h(50), 1, 'pay_at_venue')$$,
  'a player can book the hour right after it');

-- ---------------------------------------------------------------- privacy
select is((select count(*) from public.external_reservations), 0::bigint, 'players cannot read the names');
select throws_ok($$select pg_temp.reserve(60, 61)$$, '42501', null, 'players cannot write reservations');
select pg_temp.act_as('a1600000-0000-0000-0000-000000000002');
select is((select count(*) from public.external_reservations), 0::bigint, 'another owner cannot read them');
select pg_temp.act_as('a1600000-0000-0000-0000-000000000001');
select is((select count(*) from public.external_reservations), 1::bigint, 'the venue owner can');

-- ---------------------------------------------------------------- the guard itself
reset role;
select throws_ok($$select pg_temp.reserve(50, 51)$$, '23P01', null, 'a reservation cannot go over an app booking');
-- Written straight to the table, past booking_check.
select throws_ok(
  $$insert into public.bookings (court_id, booked_by, starts_at, ends_at, hours, price_breakdown, total_amount, status, payment_method)
    values ('c1600000-0000-0000-0000-000000000001', 'a1600000-0000-0000-0000-000000000003',
            pg_temp.h(48), pg_temp.h(49), 1, '[]', 200, 'accepted', 'pay_at_venue')$$,
  '23P01', null, 'a booking cannot go over a reservation, whatever writes it');
update public.bookings set status = 'cancelled_by_owner', cancel_reason = 'maintenance', cancelled_at = now()
  where court_id = 'c1600000-0000-0000-0000-000000000001';
select lives_ok($$select pg_temp.reserve(50, 51)$$, 'a cancelled booking frees the hour');

select * from finish();
rollback;
