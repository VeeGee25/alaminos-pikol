-- Closures and owner cancellations keep the hours already played.
begin;
create extension if not exists pgtap with schema extensions;

select plan(12);

insert into auth.users (id, email, raw_user_meta_data) values
  ('a2200000-0000-0000-0000-000000000001', 'owner-22@example.com', '{"full_name":"Owner 22"}'),
  ('a2200000-0000-0000-0000-000000000002', 'player-22@example.com', '{"full_name":"Player 22"}');
update public.profiles set role = 'owner', mobile_number = '+639170002201' where id = 'a2200000-0000-0000-0000-000000000001';
update public.profiles set mobile_number = '+639170002202' where id = 'a2200000-0000-0000-0000-000000000002';

insert into public.venues (id, owner_id, name, slug, address, barangay, lat, lng) values
  ('b2200000-0000-0000-0000-000000000001', 'a2200000-0000-0000-0000-000000000001',
   'Played Courts', 'played-courts-22', 'Poblacion, Alaminos City', 'Poblacion', 16.15, 119.98);
insert into public.courts (id, venue_id, name, bookable_until) values
  ('c2200000-0000-0000-0000-000000000001', 'b2200000-0000-0000-0000-000000000001', 'P1', current_date + 60),
  ('c2200000-0000-0000-0000-000000000002', 'b2200000-0000-0000-0000-000000000001', 'P2', current_date + 60);

-- Hours from the current hour.
create function pg_temp.h(p_hours integer) returns timestamptz language sql as $$
  select date_trunc('hour', now()) + make_interval(hours => p_hours);
$$;

-- A confirmed booking at ₱200 an hour, inserted directly so it can be in the past.
create function pg_temp.book(p_id uuid, p_court uuid, p_from integer, p_hours integer) returns void language sql as $$
  insert into public.bookings (id, court_id, booked_by, starts_at, ends_at, hours, price_breakdown, total_amount, status, payment_method)
  select p_id, p_court, 'a2200000-0000-0000-0000-000000000002', pg_temp.h(p_from), pg_temp.h(p_from + p_hours), p_hours,
    (select jsonb_agg(jsonb_build_object('start', pg_temp.h(p_from + i), 'rate', 200) order by i) from generate_series(0, p_hours - 1) i),
    200 * p_hours, 'accepted', 'pay_at_venue';
$$;

-- P1: finished, in progress (1 hour played, 2 to go), upcoming.
select pg_temp.book('d2200000-0000-0000-0000-000000000001', 'c2200000-0000-0000-0000-000000000001', -5, 2);
select pg_temp.book('d2200000-0000-0000-0000-000000000002', 'c2200000-0000-0000-0000-000000000001', -1, 3);
select pg_temp.book('d2200000-0000-0000-0000-000000000003', 'c2200000-0000-0000-0000-000000000001', 4, 1);
-- P2: in progress for the single-booking cancellation.
select pg_temp.book('d2200000-0000-0000-0000-000000000004', 'c2200000-0000-0000-0000-000000000002', -2, 4);

select set_config('request.jwt.claims', '{"sub":"a2200000-0000-0000-0000-000000000001","role":"authenticated"}', true);

select is(
  public.closure_conflicts('b2200000-0000-0000-0000-000000000001', array['c2200000-0000-0000-0000-000000000001']::uuid[], pg_temp.h(-6), pg_temp.h(8)),
  2, 'finished bookings are not counted');
select is(
  public.create_closure('b2200000-0000-0000-0000-000000000001', array['c2200000-0000-0000-0000-000000000001']::uuid[], pg_temp.h(-6), pg_temp.h(8), 'rain'),
  '{"closures": 1, "cancelled": 1, "shortened": 1}'::jsonb, 'one booking cut short, one cancelled');
select is(
  (select row(status, hours, total_amount)::text from public.bookings where id = 'd2200000-0000-0000-0000-000000000001'),
  row('accepted'::public.booking_status, 2, 400.00::numeric(10, 2))::text, 'a finished booking is untouched');
select is(
  (select row(status, hours, total_amount, original_total)::text from public.bookings where id = 'd2200000-0000-0000-0000-000000000002'),
  row('accepted'::public.booking_status, 1, 200.00::numeric(10, 2), 600.00::numeric(10, 2))::text,
  'a game in progress is charged for the hour played');
select ok(
  (select ends_at = pg_temp.h(0) and original_ends_at = pg_temp.h(2) and jsonb_array_length(price_breakdown) = 1 and closure_id is not null
   from public.bookings where id = 'd2200000-0000-0000-0000-000000000002'),
  'it ends at the current hour and remembers its original end');
select is(
  (select status from public.bookings where id = 'd2200000-0000-0000-0000-000000000003'),
  'cancelled_by_owner'::public.booking_status, 'an upcoming booking is cancelled');
select is(
  (select title from public.notifications where booking_id = 'd2200000-0000-0000-0000-000000000002'
     and type = 'booking_cancelled_by_owner'),
  'Court closed: booking ended early', 'the player is told');

select lives_ok(
  $$select public.owner_cancel_booking('d2200000-0000-0000-0000-000000000004', 'emergency')$$,
  'the owner can end a game in progress');
select is(
  (select row(status, hours, total_amount, original_total)::text from public.bookings where id = 'd2200000-0000-0000-0000-000000000004'),
  row('accepted'::public.booking_status, 2, 400.00::numeric(10, 2), 800.00::numeric(10, 2))::text,
  'the two hours played stay charged');
select throws_ok(
  $$select public.owner_cancel_booking('d2200000-0000-0000-0000-000000000004', 'emergency')$$,
  'P0001', 'This booking has already ended.', 'it has ended now');
select throws_ok(
  $$select public.owner_cancel_booking('d2200000-0000-0000-0000-000000000001', 'rain')$$,
  'P0001', 'This booking has already ended.', 'finished bookings cannot be cancelled');

set local role authenticated;
select throws_ok(
  $$select public.end_booking_early('d2200000-0000-0000-0000-000000000003', now(), 'rain', null)$$,
  '42501', null, 'the helper cannot be called directly');

select * from finish();
rollback;
