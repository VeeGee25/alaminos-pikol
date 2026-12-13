-- "No cancellation" venues (cancellation_cutoff_hours = -1).
begin;
create extension if not exists pgtap with schema extensions;

select plan(5);

insert into auth.users (id, email, raw_user_meta_data) values
  ('ae000000-0000-0000-0000-000000000001', 'strict12@example.com', '{"full_name":"Sam Strict"}'),
  ('ae000000-0000-0000-0000-000000000002', 'player12@example.com', '{"full_name":"Pia Player"}');
update public.profiles set role = 'owner' where id = 'ae000000-0000-0000-0000-000000000001';

insert into public.venues (id, owner_id, name, slug, address, barangay, cancellation_cutoff_hours) values
  ('be000000-0000-0000-0000-000000000001', 'ae000000-0000-0000-0000-000000000001',
   'Strict Courts', 'strict-courts-12', 'Poblacion, Alaminos City', 'Poblacion', -1);
insert into public.courts (id, venue_id, name, bookable_until) values
  ('ce000000-0000-0000-0000-000000000001', 'be000000-0000-0000-0000-000000000001', 'S1', current_date + 60);

create function pg_temp.at(p_hours integer) returns timestamptz language sql as $$
  select date_trunc('hour', now()) + make_interval(hours => p_hours);
$$;
insert into public.bookings
  (id, court_id, booked_by, starts_at, ends_at, hours, price_breakdown, total_amount, status, respond_by,
   payment_method, payment_status)
values
  ('ee000000-0000-0000-0000-000000000001', 'ce000000-0000-0000-0000-000000000001', 'ae000000-0000-0000-0000-000000000002',
   pg_temp.at(240), pg_temp.at(241), 1, '[]', 250, 'accepted', pg_temp.at(240), 'pay_at_venue', 'unpaid'),
  ('ee000000-0000-0000-0000-000000000002', 'ce000000-0000-0000-0000-000000000001', 'ae000000-0000-0000-0000-000000000002',
   pg_temp.at(260), pg_temp.at(261), 1, '[]', 250, 'pending', now() + interval '1 hour', 'pay_at_venue', 'unpaid');

select throws_ok(
  $$update public.venues set cancellation_cutoff_hours = -2 where id = 'be000000-0000-0000-0000-000000000001'$$,
  '23514', null, 'only -1 is allowed below zero');

set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'ae000000-0000-0000-0000-000000000002', 'role', 'authenticated')::text, true);

select throws_ok($$select public.player_cancel_booking('ee000000-0000-0000-0000-000000000001')$$,
  'P0001', 'This venue doesn''t allow cancellations. Please contact the venue.',
  'a confirmed booking can''t be cancelled, even days ahead');
select lives_ok($$select public.player_cancel_booking('ee000000-0000-0000-0000-000000000002')$$,
  'a request the venue hasn''t answered can still be withdrawn');
reset role;
select is((select status::text from public.bookings where id = 'ee000000-0000-0000-0000-000000000001'), 'accepted',
  'the confirmed booking stays');
select is((select status::text from public.bookings where id = 'ee000000-0000-0000-0000-000000000002'), 'cancelled_by_player',
  'the request is withdrawn');

select * from finish();
rollback;
