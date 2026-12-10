-- Phase 4 tests: search_available_courts.
begin;
create extension if not exists pgtap with schema extensions;

select plan(12);

-- ---------------------------------------------------------------- fixtures
insert into auth.users (id, email, raw_user_meta_data) values
  ('a4000000-0000-0000-0000-000000000001', 'owner-s@example.com', '{"full_name":"Owner S"}'),
  ('a4000000-0000-0000-0000-000000000002', 'player-s@example.com', '{"full_name":"Player S"}');
update public.profiles set role = 'owner', mobile_number = '+639170000011' where id = 'a4000000-0000-0000-0000-000000000001';
update public.profiles set mobile_number = '+639170000012' where id = 'a4000000-0000-0000-0000-000000000002';

insert into public.venues (id, owner_id, name, slug, address, barangay, lat, lng) values
  ('b4000000-0000-0000-0000-000000000001', 'a4000000-0000-0000-0000-000000000001',
   'Search Courts', 'search-courts-4', 'Poblacion, Alaminos City', 'Poblacion', 16.15, 119.98);

-- S1: indoor, lights, 24/7, 06–17 ₱200, 17–24 ₱300, 00–06 ₱250.
-- S2: outdoor, no lights, 06–18 every day at ₱100.
-- S3: indoor, lights, 06–24, but bookable only through tomorrow.
insert into public.courts (id, venue_id, name, is_indoor, has_lights, bookable_until) values
  ('c4000000-0000-0000-0000-000000000001', 'b4000000-0000-0000-0000-000000000001', 'S1', true, true, current_date + 60),
  ('c4000000-0000-0000-0000-000000000002', 'b4000000-0000-0000-0000-000000000001', 'S2', false, false, current_date + 60),
  ('c4000000-0000-0000-0000-000000000003', 'b4000000-0000-0000-0000-000000000001', 'S3', true, true, current_date + 1);

insert into public.court_open_hours (court_id, weekday, start_time, end_time)
select 'c4000000-0000-0000-0000-000000000001'::uuid, d, '00:00'::time, '24:00'::time from generate_series(0, 6) d
union all select 'c4000000-0000-0000-0000-000000000002'::uuid, d, '06:00', '18:00' from generate_series(0, 6) d
union all select 'c4000000-0000-0000-0000-000000000003'::uuid, d, '06:00', '24:00' from generate_series(0, 6) d;

insert into public.court_rate_rules (court_id, weekday, start_time, end_time, hourly_rate)
select 'c4000000-0000-0000-0000-000000000001'::uuid, d, '00:00'::time, '06:00'::time, 250 from generate_series(0, 6) d
union all select 'c4000000-0000-0000-0000-000000000001'::uuid, d, '06:00', '17:00', 200 from generate_series(0, 6) d
union all select 'c4000000-0000-0000-0000-000000000001'::uuid, d, '17:00', '24:00', 300 from generate_series(0, 6) d
union all select 'c4000000-0000-0000-0000-000000000002'::uuid, d, '06:00', '18:00', 100 from generate_series(0, 6) d
union all select 'c4000000-0000-0000-0000-000000000003'::uuid, d, '06:00', '24:00', 150 from generate_series(0, 6) d;

update public.courts set is_active = true where venue_id = 'b4000000-0000-0000-0000-000000000001';
update public.venues set is_published = true where id = 'b4000000-0000-0000-0000-000000000001';

-- A Manila date a week out.
create function pg_temp.d() returns date language sql as $$
  select (now() at time zone 'Asia/Manila')::date + 7;
$$;
-- Our test courts in a search result (ignores seed data).
create function pg_temp.names(p_start integer, p_hours integer, p_indoor boolean default null,
                              p_lights boolean default null, p_max numeric default null)
returns text[] language sql as $$
  select coalesce(array_agg(court_name order by court_name), '{}')
  from public.search_available_courts(pg_temp.d(), p_start, p_hours, p_indoor, p_lights, p_max, 'b4000000-0000-0000-0000-000000000001');
$$;

set local role anon;

select is(pg_temp.names(16, 2), array['S1', 'S2'], 'courts open and free for the whole range are found');
select is(
  (select total from public.search_available_courts(pg_temp.d(), 16, 2, null, null, null, 'b4000000-0000-0000-0000-000000000001')
   where court_name = 'S1'),
  500.00::numeric, 'the total is the sum of hourly rates across bands');
select is(pg_temp.names(17, 2), array['S1'], 'a court that closes during the range is excluded');
select is(pg_temp.names(23, 2), array['S1'], 'a range crossing midnight needs both days open');
select is(
  (select total from public.search_available_courts(pg_temp.d(), 23, 2, null, null, null, 'b4000000-0000-0000-0000-000000000001')),
  550.00::numeric, 'a range crossing midnight is priced with each hour''s rate');
select is(pg_temp.names(10, 1, false), array['S2'], 'the outdoor filter works');
select is(pg_temp.names(10, 1, null, true), array['S1'], 'the lights filter works');
select is(pg_temp.names(10, 2, null, null, 300), array['S2'], 'the max total filter works');
select is(
  (select count(*) from public.search_available_courts((now() at time zone 'Asia/Manila')::date - 1, 10, 1)),
  0::bigint, 'past times return nothing');
select throws_ok(
  $$select * from public.search_available_courts(pg_temp.d(), 10, 13)$$,
  '22023', null, 'more than 12 hours is refused');

-- Bookings and the booking window.
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"a4000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
select public.create_booking('c4000000-0000-0000-0000-000000000002',
  ((pg_temp.d()) + interval '11 hours') at time zone 'Asia/Manila', 1, 'pay_at_venue');
set local role anon;
select is(pg_temp.names(10, 3), array['S1'], 'a court with a live booking in the range is excluded');
select ok(not ('S3' = any(pg_temp.names(10, 1))), 'courts are excluded after their bookable_until date');

select * from finish();
rollback;
