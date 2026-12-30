-- Phase 5 tests: player and owner cancellations, closures and their effects.
begin;
create extension if not exists pgtap with schema extensions;

select plan(33);

-- ---------------------------------------------------------------- fixtures
insert into auth.users (id, email, raw_user_meta_data) values
  ('a5000000-0000-0000-0000-000000000001', 'owner-c@example.com', '{"full_name":"Owner C"}'),
  ('a5000000-0000-0000-0000-000000000002', 'owner-d@example.com', '{"full_name":"Owner D"}'),
  ('a5000000-0000-0000-0000-000000000003', 'pc1@example.com', '{"full_name":"Player C1"}'),
  ('a5000000-0000-0000-0000-000000000004', 'pc2@example.com', '{"full_name":"Player C2"}');
update public.profiles set role = 'owner', mobile_number = '+639170000021' where id = 'a5000000-0000-0000-0000-000000000001';
update public.profiles set role = 'owner', mobile_number = '+639170000022' where id = 'a5000000-0000-0000-0000-000000000002';
update public.profiles set mobile_number = '+639170000023' where id = 'a5000000-0000-0000-0000-000000000003';
update public.profiles set mobile_number = '+639170000024' where id = 'a5000000-0000-0000-0000-000000000004';

-- 24/7 courts at ₱200 every hour; venue cutoff 24 hours.
insert into public.venues (id, owner_id, name, slug, address, barangay, lat, lng, cancellation_cutoff_hours) values
  ('b5000000-0000-0000-0000-000000000001', 'a5000000-0000-0000-0000-000000000001',
   'Closure Courts', 'closure-courts-5', 'Poblacion, Alaminos City', 'Poblacion', 16.15, 119.98, 24);
insert into public.courts (id, venue_id, name, bookable_until) values
  ('c5000000-0000-0000-0000-000000000001', 'b5000000-0000-0000-0000-000000000001', 'K1', current_date + 60),
  ('c5000000-0000-0000-0000-000000000002', 'b5000000-0000-0000-0000-000000000001', 'K2', current_date + 60);
insert into public.court_open_hours (court_id, weekday, start_time, end_time)
select c, d, '00:00'::time, '24:00'::time from generate_series(0, 6) d,
  unnest(array['c5000000-0000-0000-0000-000000000001', 'c5000000-0000-0000-0000-000000000002']::uuid[]) c;
insert into public.court_rate_rules (court_id, weekday, start_time, end_time, hourly_rate)
select c, d, '00:00'::time, '24:00'::time, 200 from generate_series(0, 6) d,
  unnest(array['c5000000-0000-0000-0000-000000000001', 'c5000000-0000-0000-0000-000000000002']::uuid[]) c;
update public.courts set is_active = true where venue_id = 'b5000000-0000-0000-0000-000000000001';
update public.venues set is_published = true where id = 'b5000000-0000-0000-0000-000000000001';

-- Hours from now, on the hour.
create function pg_temp.h(p_hours integer) returns timestamptz language sql as $$
  select date_trunc('hour', now()) + make_interval(hours => p_hours);
$$;
create function pg_temp.act_as(p_uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
$$;
-- Fixture lookups bypass RLS (security definer) and prefer the live booking.
create function pg_temp.bk(p_court uuid, p_start timestamptz) returns uuid language sql security definer as $$
  select id from public.bookings where court_id = p_court and starts_at = p_start
  order by (status in ('pending', 'accepted', 'auto_accepted')) desc, cancelled_at desc nulls first limit 1;
$$;
create function pg_temp.st(p_court uuid, p_start timestamptz) returns public.booking_status language sql security definer as $$
  select status from public.bookings where id = pg_temp.bk(p_court, p_start);
$$;

-- Bookings by player 1 on K1: +48h (to be confirmed), +5h (to be confirmed), +6h (left pending).
set local role authenticated;
select pg_temp.act_as('a5000000-0000-0000-0000-000000000003');
select public.create_booking('c5000000-0000-0000-0000-000000000001', pg_temp.h(48), 1, 'pay_at_venue');
select public.create_booking('c5000000-0000-0000-0000-000000000001', pg_temp.h(5), 1, 'pay_at_venue');
select public.create_booking('c5000000-0000-0000-0000-000000000001', pg_temp.h(6), 1, 'pay_at_venue');
select pg_temp.act_as('a5000000-0000-0000-0000-000000000001');
select public.owner_decide_booking(pg_temp.bk('c5000000-0000-0000-0000-000000000001', pg_temp.h(48)), 'accept');
select public.owner_decide_booking(pg_temp.bk('c5000000-0000-0000-0000-000000000001', pg_temp.h(5)), 'accept');

-- ---------------------------------------------------------------- player cancellation
select pg_temp.act_as('a5000000-0000-0000-0000-000000000004');
select throws_ok(
  format('select public.player_cancel_booking(%L)', pg_temp.bk('c5000000-0000-0000-0000-000000000001', pg_temp.h(48))),
  'P0002', null, 'another player cannot cancel the booking');

select pg_temp.act_as('a5000000-0000-0000-0000-000000000003');
select throws_ok(
  format('select public.player_cancel_booking(%L)', pg_temp.bk('c5000000-0000-0000-0000-000000000001', pg_temp.h(5))),
  'P0001', 'It''s too late to cancel in the app. Please contact the venue.',
  'a confirmed booking inside the cutoff cannot be cancelled');
select lives_ok(
  format('select public.player_cancel_booking(%L)', pg_temp.bk('c5000000-0000-0000-0000-000000000001', pg_temp.h(6))),
  'a request still waiting for the owner can be cancelled inside the cutoff');
select lives_ok(
  format('select public.player_cancel_booking(%L)', pg_temp.bk('c5000000-0000-0000-0000-000000000001', pg_temp.h(48))),
  'a confirmed booking before the cutoff can be cancelled');
select is(pg_temp.st('c5000000-0000-0000-0000-000000000001', pg_temp.h(48)), 'cancelled_by_player'::public.booking_status,
  'the booking is marked cancelled by the player');
select throws_ok(
  format('select public.player_cancel_booking(%L)', pg_temp.bk('c5000000-0000-0000-0000-000000000001', pg_temp.h(48))),
  'P0001', 'This booking is already cancelled or declined.', 'a booking cannot be cancelled twice');

-- The slot is free again.
select pg_temp.act_as('a5000000-0000-0000-0000-000000000004');
select lives_ok(
  $$select public.create_booking('c5000000-0000-0000-0000-000000000001', pg_temp.h(48), 2, 'pay_at_venue')$$,
  'a cancelled booking frees the slot');

-- ---------------------------------------------------------------- owner cancellation
select pg_temp.act_as('a5000000-0000-0000-0000-000000000001');
select throws_ok(
  format('select public.owner_cancel_booking(%L, ''rain'')', pg_temp.bk('c5000000-0000-0000-0000-000000000001', pg_temp.h(48))),
  'P0001', 'This is still a request. Reject it instead.', 'owners reject requests instead of cancelling them');
select pg_temp.act_as('a5000000-0000-0000-0000-000000000002');
select throws_ok(
  format('select public.owner_cancel_booking(%L, ''rain'')', pg_temp.bk('c5000000-0000-0000-0000-000000000001', pg_temp.h(5))),
  '42501', null, 'another owner cannot cancel the booking');
select pg_temp.act_as('a5000000-0000-0000-0000-000000000003');
select throws_ok(
  format('select public.owner_cancel_booking(%L, ''rain'')', pg_temp.bk('c5000000-0000-0000-0000-000000000001', pg_temp.h(5))),
  '42501', null, 'the player cannot use the owner cancellation');
select pg_temp.act_as('a5000000-0000-0000-0000-000000000001');
select throws_ok(
  format('select public.owner_cancel_booking(%L, null)', pg_temp.bk('c5000000-0000-0000-0000-000000000001', pg_temp.h(5))),
  'P0001', 'Choose a reason.', 'owner cancellation needs a reason');
select lives_ok(
  format('select public.owner_cancel_booking(%L, ''maintenance'', ''Resurfacing'')', pg_temp.bk('c5000000-0000-0000-0000-000000000001', pg_temp.h(5))),
  'the owner can cancel a confirmed booking with a reason');
select is(
  (select row(status, cancel_reason, cancel_note)::text from public.bookings where id = pg_temp.bk('c5000000-0000-0000-0000-000000000001', pg_temp.h(5))),
  row('cancelled_by_owner'::public.booking_status, 'maintenance'::public.cancel_reason, 'Resurfacing')::text,
  'the cancellation keeps its reason and note');

-- ---------------------------------------------------------------- closures
-- Player 2's request at +48h (2 hours) is pending; accept it, and add one on K2 and one outside the closure.
select public.owner_decide_booking(pg_temp.bk('c5000000-0000-0000-0000-000000000001', pg_temp.h(48)), 'accept');
select pg_temp.act_as('a5000000-0000-0000-0000-000000000004');
select public.create_booking('c5000000-0000-0000-0000-000000000002', pg_temp.h(49), 1, 'pay_at_venue');
select public.create_booking('c5000000-0000-0000-0000-000000000001', pg_temp.h(60), 1, 'pay_at_venue');

select throws_ok(
  $$select public.create_closure('b5000000-0000-0000-0000-000000000001', null, pg_temp.h(47), pg_temp.h(51), 'rain')$$,
  '42501', null, 'a player cannot close courts');
select pg_temp.act_as('a5000000-0000-0000-0000-000000000002');
select throws_ok(
  $$select public.create_closure('b5000000-0000-0000-0000-000000000001', null, pg_temp.h(47), pg_temp.h(51), 'rain')$$,
  '42501', null, 'another owner cannot close the courts');

select pg_temp.act_as('a5000000-0000-0000-0000-000000000001');
select throws_ok(
  $$select public.create_closure('b5000000-0000-0000-0000-000000000001', null, pg_temp.h(51), pg_temp.h(47), 'rain')$$,
  'P0001', 'The closure must end after it starts.', 'a closure must end after it starts');
select throws_ok(
  $$select public.create_closure('b5000000-0000-0000-0000-000000000001', null, pg_temp.h(47) + interval '30 minutes', pg_temp.h(51), 'rain')$$,
  'P0001', 'Closures start and end on the hour.', 'closures are on the hour');
select throws_ok(
  $$select public.create_closure('b5000000-0000-0000-0000-000000000001', null, pg_temp.h(-5), pg_temp.h(-2), 'rain')$$,
  'P0001', 'That time has already passed.', 'past closures are refused');
select throws_ok(
  $$select public.create_closure('b5000000-0000-0000-0000-000000000001', array['c3000000-0000-0000-0000-000000000099']::uuid[], pg_temp.h(47), pg_temp.h(51), 'rain')$$,
  'P0001', 'Pick courts from this venue.', 'courts from another venue are refused');

select is(
  public.closure_conflicts('b5000000-0000-0000-0000-000000000001', null, pg_temp.h(47), pg_temp.h(51)),
  2, 'the preview counts the bookings a closure would cancel');
select is(
  public.create_closure('b5000000-0000-0000-0000-000000000001', null, pg_temp.h(47), pg_temp.h(51), 'rain', 'Typhoon signal'),
  '{"closures": 2, "cancelled": 2, "shortened": 0}'::jsonb, 'a venue-wide closure covers every court and cancels overlapping bookings');
select is((select status from public.bookings where court_id = 'c5000000-0000-0000-0000-000000000001' and starts_at = pg_temp.h(48) and booked_by = 'a5000000-0000-0000-0000-000000000004'),
  'cancelled_by_owner'::public.booking_status, 'an accepted booking in the closure is cancelled');
select is(pg_temp.st('c5000000-0000-0000-0000-000000000002', pg_temp.h(49)), 'cancelled_by_owner'::public.booking_status,
  'a pending booking in the closure is cancelled');
select is(
  (select row(cancel_reason, cancel_note, closure_id is not null)::text from public.bookings where court_id = 'c5000000-0000-0000-0000-000000000001' and starts_at = pg_temp.h(48) and booked_by = 'a5000000-0000-0000-0000-000000000004'),
  row('rain'::public.cancel_reason, 'Typhoon signal', true)::text, 'closure cancellations carry the reason, note and closure');
select is(pg_temp.st('c5000000-0000-0000-0000-000000000001', pg_temp.h(60)), 'pending'::public.booking_status,
  'bookings outside the closure are untouched');

-- Closed hours can't be booked, show as closed, and are skipped by search.
select pg_temp.act_as('a5000000-0000-0000-0000-000000000004');
select throws_ok(
  $$select public.create_booking('c5000000-0000-0000-0000-000000000002', pg_temp.h(50), 1, 'pay_at_venue')$$,
  'P0001', 'The court is closed for part of that time (rain).', 'closed hours cannot be booked');
set local role anon;
select is(
  (select row(state, closed_reason)::text from public.get_court_week('c5000000-0000-0000-0000-000000000002',
     ((pg_temp.h(50) at time zone 'Asia/Manila')::date - extract(isodow from (pg_temp.h(50) at time zone 'Asia/Manila'))::int + 1))
   where slot_start = pg_temp.h(50)),
  row('closed', 'Rain')::text, 'the calendar shows the closed hour with its reason');
select is(
  (select count(*) from public.search_available_courts(
     (pg_temp.h(50) at time zone 'Asia/Manila')::date, extract(hour from pg_temp.h(50) at time zone 'Asia/Manila')::int, 1,
     null, null, null, 'b5000000-0000-0000-0000-000000000001')),
  0::bigint, 'search skips closed courts');
select throws_ok($$select count(*) from public.court_closures$$, '42501', null, 'the public cannot read closures directly');

-- Deleting a closure reopens the hours (cancelled bookings stay cancelled).
set local role authenticated;
select pg_temp.act_as('a5000000-0000-0000-0000-000000000002');
select is((select count(*) from public.court_closures where court_id = 'c5000000-0000-0000-0000-000000000002'), 0::bigint,
  'other owners cannot see the closures');
select pg_temp.act_as('a5000000-0000-0000-0000-000000000001');
select lives_ok(
  $$select public.delete_closure((select id from public.court_closures where court_id = 'c5000000-0000-0000-0000-000000000002'))$$,
  'the owner can remove an upcoming closure');
select pg_temp.act_as('a5000000-0000-0000-0000-000000000004');
select lives_ok(
  $$select public.create_booking('c5000000-0000-0000-0000-000000000002', pg_temp.h(50), 1, 'pay_at_venue')$$,
  'hours are bookable again after the closure is removed');
select is(pg_temp.st('c5000000-0000-0000-0000-000000000002', pg_temp.h(49)), 'cancelled_by_owner'::public.booking_status,
  'bookings cancelled by the closure stay cancelled');

select * from finish();
rollback;
