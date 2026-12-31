begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

insert into auth.users (id, email) values
  ('a0240000-0000-0000-0000-000000000001', 'walkin-owner@test.local'),
  ('a0240000-0000-0000-0000-000000000002', 'walkin-other@test.local');
update public.profiles set role = 'owner' where id = 'a0240000-0000-0000-0000-000000000001';
insert into public.venues (id, owner_id, name, slug, address, barangay)
  values ('b0240000-0000-0000-0000-000000000001', 'a0240000-0000-0000-0000-000000000001', 'Walk-in Venue', 'walk-in-venue-test', 'Road', 'Poblacion');
insert into public.courts (id, venue_id, name) values ('c0240000-0000-0000-0000-000000000001', 'b0240000-0000-0000-0000-000000000001', 'Court 1');
insert into public.court_open_hours (court_id, weekday, start_time, end_time)
  select 'c0240000-0000-0000-0000-000000000001', d, '00:00', '24:00' from generate_series(0, 6) d;

create function pg_temp.hour_from_now(n int) returns timestamptz language sql as
  $$ select date_trunc('hour', now()) + make_interval(hours => n) $$;

set local role authenticated;
set local request.jwt.claims = '{"sub":"a0240000-0000-0000-0000-000000000002","role":"authenticated"}';
select throws_ok(
  $$ select public.owner_add_walk_in('c0240000-0000-0000-0000-000000000001', pg_temp.hour_from_now(2), 1, 'Ben') $$,
  '42501', null, 'only the venue owner can add one');

set local request.jwt.claims = '{"sub":"a0240000-0000-0000-0000-000000000001","role":"authenticated"}';
select lives_ok(
  $$ select public.owner_add_walk_in('c0240000-0000-0000-0000-000000000001', pg_temp.hour_from_now(0), 2, '  ') $$,
  'the hour under way can be reserved');
select results_eq(
  $$ select name, source from public.external_reservations where court_id = 'c0240000-0000-0000-0000-000000000001' $$,
  $$ values ('Walk-in'::text, 'walk_in'::text) $$, 'a blank name becomes Walk-in');
select throws_ok(
  $$ select public.owner_add_walk_in('c0240000-0000-0000-0000-000000000001', pg_temp.hour_from_now(1), 1, 'Ana') $$,
  'P0001', 'Part of that time is already taken.', 'no double booking');
select throws_ok(
  $$ select public.owner_add_walk_in('c0240000-0000-0000-0000-000000000001', pg_temp.hour_from_now(-1), 1, 'Ana') $$,
  'P0001', null, 'not in the past');

set local request.jwt.claims = '{"sub":"a0240000-0000-0000-0000-000000000002","role":"authenticated"}';
select throws_ok(
  $$ select public.owner_remove_walk_in(id) from (select 'd0240000-0000-0000-0000-000000000001'::uuid as id) x $$,
  'P0002', null, 'a stranger cannot remove');

set local request.jwt.claims = '{"sub":"a0240000-0000-0000-0000-000000000001","role":"authenticated"}';
select lives_ok(
  $$ select public.owner_remove_walk_in(id) from public.external_reservations where court_id = 'c0240000-0000-0000-0000-000000000001' $$,
  'the owner can remove it');

select * from finish();
rollback;
