-- Phase 10 tests: admin user search, role and suspension guards, venue
-- suspension (with owner notifications) and weekly booking stats.
begin;
create extension if not exists pgtap with schema extensions;

select plan(26);

-- ---------------------------------------------------------------- fixtures
insert into auth.users (id, email, raw_user_meta_data) values
  ('aa000000-0000-0000-0000-000000000001', 'boss10@example.com', '{"full_name":"Bea Boss"}'),
  ('aa000000-0000-0000-0000-000000000002', 'venue10@example.com', '{"full_name":"Oscar Owner"}'),
  ('aa000000-0000-0000-0000-000000000003', 'play_er10@example.com', '{"full_name":"Paula Player"}'),
  ('aa000000-0000-0000-0000-000000000004', 'quiet10@example.com', '{"full_name":"Quinn Quiet"}');
update public.profiles set role = 'admin', mobile_number = '+639170000101' where id = 'aa000000-0000-0000-0000-000000000001';
update public.profiles set role = 'owner', mobile_number = '+639170000102' where id = 'aa000000-0000-0000-0000-000000000002';
update public.profiles set mobile_number = '+639170000103' where id = 'aa000000-0000-0000-0000-000000000003';
update public.profiles set role = 'owner', mobile_number = '+639170000104' where id = 'aa000000-0000-0000-0000-000000000004';

insert into public.venues (id, owner_id, name, slug, address, barangay, lat, lng) values
  ('ba000000-0000-0000-0000-000000000001', 'aa000000-0000-0000-0000-000000000002',
   'Admin Test Courts', 'admin-test-courts-10', 'Poblacion, Alaminos City', 'Poblacion', 16.15, 119.98);
insert into public.courts (id, venue_id, name, bookable_until) values
  ('ca000000-0000-0000-0000-000000000001', 'ba000000-0000-0000-0000-000000000001', 'A1', current_date + 60);
insert into public.court_open_hours (court_id, weekday, start_time, end_time)
select 'ca000000-0000-0000-0000-000000000001', d, '00:00'::time, '24:00'::time from generate_series(0, 6) d;
insert into public.court_rate_rules (court_id, weekday, start_time, end_time, hourly_rate)
select 'ca000000-0000-0000-0000-000000000001', d, '00:00'::time, '24:00'::time, 250 from generate_series(0, 6) d;
update public.courts set is_active = true where id = 'ca000000-0000-0000-0000-000000000001';
update public.venues set is_published = true where id = 'ba000000-0000-0000-0000-000000000001';

create function pg_temp.act_as(p_uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.notes(p_uid uuid, p_type text) returns bigint language sql security definer as $$
  select count(*) from public.notifications where user_id = p_uid and type::text = p_type;
$$;
create function pg_temp.suspended(p_venue uuid) returns boolean language sql security definer as $$
  select is_suspended from public.venues where id = p_venue;
$$;

-- Bookings this week, stored directly: two confirmed (one paid, 2 h), one
-- cancelled, one no-show. Plus one 10 weeks ago, outside the default window.
-- Start inside the current Manila week; the first hour of the week is a
-- safe anchor for every weekday the test may run on.
create function pg_temp.wk(p_hours integer) returns timestamptz language sql as $$
  select (date_trunc('week', now() at time zone 'Asia/Manila') + make_interval(hours => p_hours))
    at time zone 'Asia/Manila';
$$;
insert into public.bookings
  (court_id, booked_by, starts_at, ends_at, hours, price_breakdown, total_amount, status, respond_by,
   payment_method, payment_status, is_no_show)
values
  ('ca000000-0000-0000-0000-000000000001', 'aa000000-0000-0000-0000-000000000003', pg_temp.wk(6), pg_temp.wk(8), 2,
   '[]', 500, 'accepted', pg_temp.wk(6), 'pay_at_venue', 'paid', false),
  ('ca000000-0000-0000-0000-000000000001', 'aa000000-0000-0000-0000-000000000003', pg_temp.wk(10), pg_temp.wk(11), 1,
   '[]', 250, 'auto_accepted', pg_temp.wk(10), 'pay_at_venue', 'unpaid', true),
  ('ca000000-0000-0000-0000-000000000001', 'aa000000-0000-0000-0000-000000000003', pg_temp.wk(12), pg_temp.wk(13), 1,
   '[]', 250, 'cancelled_by_player', pg_temp.wk(12), 'pay_at_venue', 'unpaid', false),
  ('ca000000-0000-0000-0000-000000000001', 'aa000000-0000-0000-0000-000000000003', pg_temp.wk(-24 * 70), pg_temp.wk(-24 * 70 + 1), 1,
   '[]', 250, 'accepted', pg_temp.wk(-24 * 70), 'pay_at_venue', 'paid', false);

-- ---------------------------------------------------------------- only admins
set local role authenticated;
select pg_temp.act_as('aa000000-0000-0000-0000-000000000003');
select throws_ok('select * from public.admin_list_users()', '42501', 'Only admins can list users',
  'a player can''t list users');
select throws_ok('select * from public.admin_booking_stats()', '42501', 'Only admins can view stats',
  'a player can''t view stats');
select throws_ok(
  $$select public.admin_set_venue_suspended('ba000000-0000-0000-0000-000000000001', true)$$,
  '42501', 'Only admins can suspend venues', 'a player can''t suspend a venue');
select pg_temp.act_as('aa000000-0000-0000-0000-000000000002');
select throws_ok('select * from public.admin_list_users()', '42501', 'Only admins can list users',
  'an owner can''t list users');

-- ---------------------------------------------------------------- user search
select pg_temp.act_as('aa000000-0000-0000-0000-000000000001');
select is(
  (select email from public.admin_list_users('paula') limit 1), 'play_er10@example.com',
  'search by name returns the email from auth.users');
select is(
  (select count(*) from public.admin_list_users('venue10@')), 1::bigint, 'search matches email');
select is(
  (select count(*) from public.admin_list_users('+639170000104')), 1::bigint, 'search matches mobile number');
select is(
  (select count(*) from public.admin_list_users('pla__er10')), 0::bigint,
  '_ in the search is a plain character, not a wildcard');
select is(
  (select count(*) from public.admin_list_users('play_er10')), 1::bigint, 'a real underscore still matches');
select ok(
  (select bool_and(role = 'owner') from public.admin_list_users(null, 'owner')), 'filter by role');
select is(
  (select booking_count from public.admin_list_users('paula')), 4::bigint, 'booking count per user');
select is(
  (select no_show_count from public.admin_list_users('paula')), 1::bigint, 'no-show count per user');
select is(
  (select venue_count from public.admin_list_users('oscar')), 1::bigint, 'venue count per owner');
select is(
  (select count(*) from public.admin_list_users(null, null, null, 2)), 2::bigint, 'limit pages the list');
select ok(
  (select min(total_count) from public.admin_list_users(null, null, null, 2)) >= 4,
  'total_count counts every match, not just the page');

-- ---------------------------------------------------------------- roles
select throws_ok(
  $$select public.admin_set_user_role('aa000000-0000-0000-0000-000000000002', 'player')$$,
  'P0001', 'This user still owns venues. Suspend the venues instead of removing the owner role.',
  'an owner with venues can''t be made a player');
select lives_ok(
  $$select public.admin_set_user_role('aa000000-0000-0000-0000-000000000004', 'player')$$,
  'an owner without venues can be made a player');
select throws_ok(
  $$select public.admin_set_user_role('aa000000-0000-0000-0000-000000000001', 'player')$$,
  '42501', 'Admins cannot change their own role', 'admins can''t change their own role');

-- ---------------------------------------------------------------- venue suspension
select lives_ok(
  $$select public.admin_set_venue_suspended('ba000000-0000-0000-0000-000000000001', true, 'Unsafe net posts')$$,
  'admin suspends a venue with a note');
select ok(pg_temp.suspended('ba000000-0000-0000-0000-000000000001'), 'the venue is suspended');
select ok(not public.venue_is_public('ba000000-0000-0000-0000-000000000001'), 'a suspended venue is not public');
select is(pg_temp.notes('aa000000-0000-0000-0000-000000000002', 'venue_suspended'), 1::bigint,
  'the owner is notified of the suspension');
select public.admin_set_venue_suspended('ba000000-0000-0000-0000-000000000001', true);
select is(pg_temp.notes('aa000000-0000-0000-0000-000000000002', 'venue_suspended'), 1::bigint,
  'suspending again changes nothing and sends nothing');
select public.admin_set_venue_suspended('ba000000-0000-0000-0000-000000000001', false);
select is(pg_temp.notes('aa000000-0000-0000-0000-000000000002', 'venue_restored'), 1::bigint,
  'the owner is notified when the venue is restored');

-- ---------------------------------------------------------------- stats
select is(
  (select row(bookings, hours, cancelled, no_shows, paid_amount)::text
   from public.admin_booking_stats()
   where venue_id = 'ba000000-0000-0000-0000-000000000001'
     and week_start = date_trunc('week', now() at time zone 'Asia/Manila')::date),
  row(2::bigint, 3::bigint, 1::bigint, 1::bigint, 500.00::numeric)::text,
  'this week: 2 bookings, 3 hours, 1 cancelled, 1 no-show, ₱500 paid');
select is(
  (select count(*) from public.admin_booking_stats(8) where venue_id = 'ba000000-0000-0000-0000-000000000001'),
  1::bigint, 'a booking 10 weeks ago is outside the 8-week window');

select * from finish();
rollback;
