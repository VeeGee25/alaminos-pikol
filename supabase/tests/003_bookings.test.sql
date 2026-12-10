-- Phase 3 tests: pricing, booking rules, the slot hold, owner decisions,
-- auto-accept, the weekly calendar and booking visibility.
begin;
create extension if not exists pgtap with schema extensions;

select plan(47);

-- ---------------------------------------------------------------- fixtures
insert into auth.users (id, email, raw_user_meta_data) values
  ('a3000000-0000-0000-0000-000000000001', 'owner-a3@example.com', '{"full_name":"Owner A"}'),
  ('a3000000-0000-0000-0000-000000000002', 'owner-b3@example.com', '{"full_name":"Owner B"}'),
  ('a3000000-0000-0000-0000-000000000003', 'p1@example.com', '{"full_name":"Player One"}'),
  ('a3000000-0000-0000-0000-000000000004', 'p2@example.com', '{"full_name":"Player Two"}'),
  ('a3000000-0000-0000-0000-000000000005', 'p3@example.com', '{"full_name":"Player Three"}'),
  ('a3000000-0000-0000-0000-000000000006', 'p4@example.com', '{"full_name":"No Mobile"}');
update public.profiles set role = 'owner', mobile_number = '+639170000001' where id = 'a3000000-0000-0000-0000-000000000001';
update public.profiles set role = 'owner', mobile_number = '+639170000002' where id = 'a3000000-0000-0000-0000-000000000002';
update public.profiles set mobile_number = '+639170000003' where id = 'a3000000-0000-0000-0000-000000000003';
update public.profiles set mobile_number = '+639170000004' where id = 'a3000000-0000-0000-0000-000000000004';
update public.profiles set mobile_number = '+639170000005' where id = 'a3000000-0000-0000-0000-000000000005';

insert into public.venues (id, owner_id, name, slug, address, barangay, lat, lng) values
  ('b3000000-0000-0000-0000-000000000001', 'a3000000-0000-0000-0000-000000000001',
   'Test Courts', 'test-courts-3', 'Poblacion, Alaminos City', 'Poblacion', 16.15, 119.98);

-- C1: 24/7. 00–06 ₱250 (Tuesday ₱260), 06–17 ₱200, 17–24 ₱300.
-- C2: Mondays 06–24 only. C3: never activated.
insert into public.courts (id, venue_id, name, bookable_until) values
  ('c3000000-0000-0000-0000-000000000001', 'b3000000-0000-0000-0000-000000000001', 'C1', current_date + 60),
  ('c3000000-0000-0000-0000-000000000002', 'b3000000-0000-0000-0000-000000000001', 'C2', current_date + 60),
  ('c3000000-0000-0000-0000-000000000003', 'b3000000-0000-0000-0000-000000000001', 'C3', current_date + 60);

insert into public.court_open_hours (court_id, weekday, start_time, end_time)
select 'c3000000-0000-0000-0000-000000000001'::uuid, d, '00:00'::time, '24:00'::time from generate_series(0, 6) d
union all select 'c3000000-0000-0000-0000-000000000002', 1, '06:00', '24:00'
union all select 'c3000000-0000-0000-0000-000000000003', 1, '06:00', '24:00';

insert into public.court_rate_rules (court_id, weekday, start_time, end_time, hourly_rate)
select 'c3000000-0000-0000-0000-000000000001'::uuid, d, '00:00'::time, '06:00'::time, case when d = 2 then 260 else 250 end from generate_series(0, 6) d
union all select 'c3000000-0000-0000-0000-000000000001', d, '06:00', '17:00', 200 from generate_series(0, 6) d
union all select 'c3000000-0000-0000-0000-000000000001', d, '17:00', '24:00', 300 from generate_series(0, 6) d
union all select 'c3000000-0000-0000-0000-000000000002', 1, '06:00', '24:00', 150
union all select 'c3000000-0000-0000-0000-000000000003', 1, '06:00', '24:00', 150;

update public.courts set is_active = true where id in ('c3000000-0000-0000-0000-000000000001', 'c3000000-0000-0000-0000-000000000002');
update public.venues set is_published = true where id = 'b3000000-0000-0000-0000-000000000001';

-- Monday of next week (Manila), always at least a day away.
create function pg_temp.mon() returns date language sql as $$
  select (date_trunc('week', (now() at time zone 'Asia/Manila')::date + 7))::date;
$$;
-- Instant of a Manila hour, counted in days from that Monday.
create function pg_temp.at(p_day integer, p_hour integer) returns timestamptz language sql as $$
  select ((pg_temp.mon() + p_day) + make_interval(hours => p_hour)) at time zone 'Asia/Manila';
$$;
create function pg_temp.act_as(p_uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
$$;

-- ---------------------------------------------------------------- pricing
set local role anon;

select is(
  (public.quote_booking('c3000000-0000-0000-0000-000000000001', pg_temp.at(0, 16), 2) ->> 'total')::numeric,
  500.00, 'a booking across two rate bands is priced hour by hour (₱200 + ₱300)');
select is(
  (select array_agg((e ->> 'rate')::numeric) from jsonb_array_elements(
    public.quote_booking('c3000000-0000-0000-0000-000000000001', pg_temp.at(0, 23), 2) -> 'breakdown') e),
  array[300.00, 260.00]::numeric[],
  'a booking crossing midnight uses Monday''s rate for 23:00 and Tuesday''s for 00:00');
select is(
  (public.quote_booking('c3000000-0000-0000-0000-000000000001', pg_temp.at(6, 22), 4) ->> 'total')::numeric,
  1100.00, 'a 24/7 court can be booked from Sunday night into Monday');
select throws_ok(
  $$select public.quote_booking('c3000000-0000-0000-0000-000000000002', pg_temp.at(0, 23), 2)$$,
  'P0001', 'Part of that time is outside the court''s opening hours.',
  'crossing midnight into closed hours is refused');
select throws_ok(
  $$select public.quote_booking('c3000000-0000-0000-0000-000000000002', pg_temp.at(0, 3), 1)$$,
  'P0001', 'Part of that time is outside the court''s opening hours.',
  'hours outside opening hours are refused');
select throws_like(
  $$select public.quote_booking('c3000000-0000-0000-0000-000000000001', pg_temp.at(70, 10), 1)$$,
  'Bookings for this court are open through %', 'slots after bookable_until are refused');
select throws_ok(
  $$select public.quote_booking('c3000000-0000-0000-0000-000000000001', date_trunc('hour', now()) - interval '1 hour', 1)$$,
  'P0001', 'That time has already started. Pick a later slot.', 'past slots are refused');
select throws_ok(
  $$select public.quote_booking('c3000000-0000-0000-0000-000000000001', pg_temp.at(0, 10) + interval '30 minutes', 1)$$,
  'P0001', 'Bookings start on the hour.', 'bookings must start on the hour');
select throws_ok(
  $$select public.quote_booking('c3000000-0000-0000-0000-000000000003', pg_temp.at(0, 10), 1)$$,
  'P0001', 'This court isn''t taking bookings right now.', 'inactive courts are refused');
select throws_ok(
  $$select public.quote_booking('c3000000-0000-0000-0000-000000000001', pg_temp.at(0, 6), 13)$$,
  'P0001', 'Pick between 1 and 12 hours.', 'bookings are capped at 12 hours');
select throws_ok(
  $$select public.create_booking('c3000000-0000-0000-0000-000000000001', pg_temp.at(0, 10), 1, 'pay_at_venue')$$,
  '42501', null, 'anonymous visitors cannot book');
select throws_ok(
  $$select count(*) from public.bookings$$,
  '42501', null, 'anonymous visitors cannot read bookings');

-- ---------------------------------------------------------------- the <30-minute rule
reset role;
select is(public.booking_initial_status('2026-01-05 10:00+08', '2026-01-05 09:31+08'), 'auto_accepted'::public.booking_status,
  'a booking starting in 29 minutes is auto-accepted');
select is(public.booking_initial_status('2026-01-05 10:00+08', '2026-01-05 09:30+08'), 'pending'::public.booking_status,
  'a booking starting in exactly 30 minutes waits for the owner');
select is(public.booking_initial_status('2026-01-05 10:00+08', '2026-01-05 08:00+08'), 'pending'::public.booking_status,
  'a booking starting in 2 hours waits for the owner');

-- ---------------------------------------------------------------- creating bookings
set local role authenticated;
select pg_temp.act_as('a3000000-0000-0000-0000-000000000006');
select throws_ok(
  $$select public.create_booking('c3000000-0000-0000-0000-000000000001', pg_temp.at(0, 10), 1, 'pay_at_venue')$$,
  'P0001', 'Add your name and mobile number before booking.', 'an incomplete profile cannot book');

select pg_temp.act_as('a3000000-0000-0000-0000-000000000003');
select lives_ok(
  $$select public.create_booking('c3000000-0000-0000-0000-000000000001', pg_temp.at(0, 16), 2, 'gcash_qr')$$,
  'a player can request a booking');
select is(
  (select status from public.bookings where starts_at = pg_temp.at(0, 16)),
  'pending'::public.booking_status, 'a booking more than 30 minutes away starts as pending');
select is(
  (select respond_by from public.bookings where starts_at = pg_temp.at(0, 16)),
  now() + interval '5 minutes', 'the owner has 5 minutes to respond');
select is(
  (select total_amount from public.bookings where starts_at = pg_temp.at(0, 16)),
  500.00::numeric, 'the total is computed on the server and saved');
select throws_ok(
  $$insert into public.bookings (court_id, booked_by, starts_at, ends_at, hours, price_breakdown, total_amount, payment_method)
    values ('c3000000-0000-0000-0000-000000000001', 'a3000000-0000-0000-0000-000000000003',
            pg_temp.at(1, 10), pg_temp.at(1, 11), 1, '[]', 1, 'pay_at_venue')$$,
  '42501', null, 'players cannot insert bookings directly');
select throws_ok(
  $$update public.bookings set total_amount = 1 where booked_by = 'a3000000-0000-0000-0000-000000000003'$$,
  '42501', null, 'players cannot edit bookings directly');

-- The pending booking holds the slot.
select pg_temp.act_as('a3000000-0000-0000-0000-000000000004');
select throws_ok(
  $$select public.create_booking('c3000000-0000-0000-0000-000000000001', pg_temp.at(0, 17), 1, 'pay_at_venue')$$,
  'P0001', 'Part of that time is already taken. Pick another slot.', 'a pending booking holds the slot');
reset role;
select throws_ok(
  $$insert into public.bookings (court_id, booked_by, starts_at, ends_at, hours, price_breakdown, total_amount, status, respond_by, payment_method)
    values ('c3000000-0000-0000-0000-000000000001', 'a3000000-0000-0000-0000-000000000004',
            pg_temp.at(0, 17), pg_temp.at(0, 19), 2, '[]', 1, 'pending', now(), 'pay_at_venue')$$,
  '23P01', null, 'the exclusion constraint blocks overlapping live bookings');
set local role authenticated;
select pg_temp.act_as('a3000000-0000-0000-0000-000000000005');
select is((select count(*) from public.bookings), 0::bigint, 'players cannot see other players'' bookings');

-- ---------------------------------------------------------------- owner decisions
select pg_temp.act_as('a3000000-0000-0000-0000-000000000003');
select throws_ok(
  $$select public.owner_decide_booking((select id from public.bookings where starts_at = pg_temp.at(0, 16)), 'accept')$$,
  '42501', null, 'a player cannot accept their own booking');
select pg_temp.act_as('a3000000-0000-0000-0000-000000000002');
select throws_ok(
  $$select public.owner_decide_booking('00000000-0000-0000-0000-000000000000'::uuid, 'accept')$$,
  'P0002', null, 'unknown bookings are reported as not found');
reset role;
create temp table t_ids as select id from public.bookings where starts_at = pg_temp.at(0, 16);
grant select on t_ids to authenticated;
set local role authenticated;
select pg_temp.act_as('a3000000-0000-0000-0000-000000000002');
select throws_ok(
  $$select public.owner_decide_booking((select id from t_ids), 'accept')$$,
  '42501', null, 'another owner cannot respond to the booking');

select pg_temp.act_as('a3000000-0000-0000-0000-000000000001');
select is((select count(*) from public.profiles where id = 'a3000000-0000-0000-0000-000000000003'), 1::bigint,
  'the venue owner can see the player who booked');
select throws_ok(
  $$select public.owner_decide_booking((select id from public.bookings where starts_at = pg_temp.at(0, 16)), 'reject', ' ')$$,
  'P0001', 'Add a short reason for the player.', 'rejecting needs a reason');
select is(
  public.owner_decide_booking((select id from public.bookings where starts_at = pg_temp.at(0, 16)), 'reject', 'Court reserved for a tournament'),
  'rejected'::public.booking_status, 'the owner can reject with a reason');
select throws_ok(
  $$select public.owner_decide_booking((select id from public.bookings where starts_at = pg_temp.at(0, 16)), 'accept')$$,
  'P0001', 'This booking was already handled.', 'a booking can be decided only once');

-- The rejected booking frees the slot.
select pg_temp.act_as('a3000000-0000-0000-0000-000000000004');
select lives_ok(
  $$select public.create_booking('c3000000-0000-0000-0000-000000000001', pg_temp.at(0, 16), 2, 'pay_at_venue')$$,
  'a rejected booking frees the slot');
select pg_temp.act_as('a3000000-0000-0000-0000-000000000001');
select is(
  public.owner_decide_booking((select id from public.bookings where starts_at = pg_temp.at(0, 16) and status = 'pending'), 'accept'),
  'accepted'::public.booking_status, 'the owner can accept');
select pg_temp.act_as('a3000000-0000-0000-0000-000000000003');
select throws_ok(
  $$select public.create_booking('c3000000-0000-0000-0000-000000000001', pg_temp.at(0, 15), 2, 'pay_at_venue')$$,
  'P0001', null, 'an accepted booking holds the slot');

-- ---------------------------------------------------------------- auto-accept
select lives_ok(
  $$select public.create_booking('c3000000-0000-0000-0000-000000000001', pg_temp.at(2, 10), 1, 'pay_at_venue')$$,
  'a second request is created');
reset role;
update public.bookings set respond_by = now() - interval '1 minute' where starts_at = pg_temp.at(2, 10);
select is(
  (select public.effective_booking_status(status, respond_by) from public.bookings where starts_at = pg_temp.at(2, 10)),
  'auto_accepted'::public.booking_status, 'a pending booking past its 5 minutes counts as accepted before cron runs');
select ok(public.auto_accept_expired_bookings() >= 1, 'the auto-accept job flips expired requests');
select is(
  (select status from public.bookings where starts_at = pg_temp.at(2, 10)),
  'auto_accepted'::public.booking_status, 'the expired request is now auto-accepted');
select is((select count(*) from cron.job where jobname = 'auto-accept-bookings'), 1::bigint,
  'the auto-accept job is scheduled');

-- Owner responding too late: the booking is auto-accepted, not rejected.
set local role authenticated;
select pg_temp.act_as('a3000000-0000-0000-0000-000000000003');
select public.create_booking('c3000000-0000-0000-0000-000000000001', pg_temp.at(2, 12), 1, 'pay_at_venue');
reset role;
update public.bookings set respond_by = now() - interval '1 second' where starts_at = pg_temp.at(2, 12);
set local role authenticated;
select pg_temp.act_as('a3000000-0000-0000-0000-000000000001');
select is(
  public.owner_decide_booking((select id from public.bookings where starts_at = pg_temp.at(2, 12)), 'reject', 'Too late'),
  'auto_accepted'::public.booking_status, 'a response after the window returns auto_accepted');

-- ---------------------------------------------------------------- weekly calendar
select pg_temp.act_as('a3000000-0000-0000-0000-000000000003');
select public.create_booking('c3000000-0000-0000-0000-000000000001', pg_temp.at(3, 10), 1, 'pay_at_venue');
set local role anon;
select is((select count(*) from public.get_court_week('c3000000-0000-0000-0000-000000000001', pg_temp.mon())), 168::bigint,
  'the week has 168 hourly cells');
select is(
  (select array_agg(state order by slot_start) from public.get_court_week('c3000000-0000-0000-0000-000000000001', pg_temp.mon())
   where slot_start in (pg_temp.at(0, 15), pg_temp.at(0, 16), pg_temp.at(3, 10), pg_temp.at(3, 11))),
  array['available', 'booked', 'pending', 'available'],
  'cells show available, booked and pending (held) states');
select is(
  (select state from public.get_court_week('c3000000-0000-0000-0000-000000000002', pg_temp.mon()) where slot_start = pg_temp.at(0, 3)),
  'outside', 'hours outside opening hours are marked outside');
set local role authenticated;
select pg_temp.act_as('a3000000-0000-0000-0000-000000000003');
select is(
  (select array_agg(is_mine order by slot_start) from public.get_court_week('c3000000-0000-0000-0000-000000000001', pg_temp.mon())
   where slot_start in (pg_temp.at(0, 16), pg_temp.at(3, 10))),
  array[false, true], 'players see which held cells are theirs, and nothing about others');

-- ---------------------------------------------------------------- history stays visible
reset role;
update public.courts set is_active = false where id = 'c3000000-0000-0000-0000-000000000001';
set local role authenticated;
select pg_temp.act_as('a3000000-0000-0000-0000-000000000003');
select is((select count(*) from public.courts where id = 'c3000000-0000-0000-0000-000000000001'), 1::bigint,
  'a player still sees a court they booked after it is made inactive');
select pg_temp.act_as('a3000000-0000-0000-0000-000000000001');
select throws_ok(
  $$delete from public.courts where id = 'c3000000-0000-0000-0000-000000000001'$$,
  '23503', null, 'a court with bookings cannot be deleted');

select * from finish();
rollback;
