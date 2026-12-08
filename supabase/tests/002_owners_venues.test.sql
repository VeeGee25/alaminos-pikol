-- Phase 2 tests: owner applications, venues, courts, hours, rates, gaps, publishing.
begin;
create extension if not exists pgtap with schema extensions;

select plan(30);

-- Fixtures: admin, two would-be owners, one player.
insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-0000-0000-000000000001', 'admin@example.com', '{}'),
  ('a0000000-0000-0000-0000-000000000002', 'owner-a@example.com', '{"full_name":"Owner A"}'),
  ('a0000000-0000-0000-0000-000000000003', 'owner-b@example.com', '{"full_name":"Owner B"}'),
  ('a0000000-0000-0000-0000-000000000004', 'player@example.com', '{"full_name":"Player P"}');
update public.profiles set role = 'admin' where id = 'a0000000-0000-0000-0000-000000000001';
update public.profiles set role = 'owner' where id = 'a0000000-0000-0000-0000-000000000003';

create function pg_temp.act_as(p_uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
$$;

-- ---------------------------------------------------------------- applications
set local role authenticated;
select pg_temp.act_as('a0000000-0000-0000-0000-000000000002');

select lives_ok(
  $$select public.submit_owner_application('A Courts', '+639171111111', 'Poblacion, Alaminos City')$$,
  'a player can apply to become an owner');
select throws_ok(
  $$select public.submit_owner_application('A Courts again', '+639171111111', 'Poblacion, Alaminos City')$$,
  'P0001', null, 'a second pending application is refused');
select throws_ok(
  $$insert into public.venues (owner_id, name, slug, address, barangay)
    values ('a0000000-0000-0000-0000-000000000002', 'Nope', 'nope', 'Somewhere 123', 'Lucap')$$,
  '42501', null, 'a player cannot create a venue');
select throws_ok(
  $$select public.approve_owner_application((select id from public.owner_applications limit 1))$$,
  '42501', null, 'a player cannot approve applications');

select pg_temp.act_as('a0000000-0000-0000-0000-000000000001');
select lives_ok(
  $$select public.approve_owner_application((select id from public.owner_applications where user_id = 'a0000000-0000-0000-0000-000000000002'))$$,
  'an admin can approve an application');
reset role;
select is((select role from public.profiles where id = 'a0000000-0000-0000-0000-000000000002'),
  'owner'::public.user_role, 'approval makes the applicant an owner');

-- ---------------------------------------------------------------- venues
set local role authenticated;
select pg_temp.act_as('a0000000-0000-0000-0000-000000000002');
select lives_ok(
  $$insert into public.venues (id, owner_id, name, slug, address, barangay, gcash_number)
    values ('b0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000002',
            'A Courts', 'a-courts', 'Poblacion, Alaminos City', 'Poblacion', '+639171111111')$$,
  'an approved owner can create a venue');
select throws_ok(
  $$update public.venues set is_suspended = true where id = 'b0000000-0000-0000-0000-000000000001'$$,
  '42501', null, 'an owner cannot change the suspension flag');
select lives_ok(
  $$insert into public.courts (id, venue_id, name) values
      ('c0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000001', 'Court 1'),
      ('c0000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000001', 'Court 2')$$,
  'an owner can add courts to their venue');

-- Owner B cannot touch owner A's venue or courts.
select pg_temp.act_as('a0000000-0000-0000-0000-000000000003');
update public.venues set name = 'Hijacked' where id = 'b0000000-0000-0000-0000-000000000001';
select throws_ok(
  $$select public.set_court_schedule('c0000000-0000-0000-0000-000000000001', '[]', '[]')$$,
  '42501', null, 'another owner cannot edit the schedule');
select throws_ok(
  $$insert into public.courts (venue_id, name) values ('b0000000-0000-0000-0000-000000000001', 'Sneaky')$$,
  '42501', null, 'another owner cannot add courts');
reset role;
select is((select name from public.venues where id = 'b0000000-0000-0000-0000-000000000001'), 'A Courts',
  'another owner cannot rename the venue');

-- ---------------------------------------------------------------- schedules
set local role authenticated;
select pg_temp.act_as('a0000000-0000-0000-0000-000000000002');

-- Overlapping rate rules on the same day are rejected.
select throws_ok(
  $$select public.set_court_schedule('c0000000-0000-0000-0000-000000000001',
      '[{"weekday":1,"start":6,"end":22}]',
      '[{"weekday":1,"start":6,"end":18,"rate":200},{"weekday":1,"start":17,"end":22,"rate":300}]')$$,
  '23P01', null, 'overlapping rate rules are rejected');
select throws_ok(
  $$select public.set_court_schedule('c0000000-0000-0000-0000-000000000001',
      '[{"weekday":1,"start":6,"end":12},{"weekday":1,"start":10,"end":14}]', '[]')$$,
  '23P01', null, 'overlapping open hours are rejected');
select lives_ok(
  $$select public.set_court_schedule('c0000000-0000-0000-0000-000000000001',
      '[{"weekday":1,"start":6,"end":12},{"weekday":1,"start":12,"end":18}]', '[]')$$,
  'touching ranges (06–12, 12–18) are allowed');

-- Court 1: open 06–22 every day, rates only 06–17 → 5 unpriced hours a day.
select lives_ok(
  $$select public.set_court_schedule('c0000000-0000-0000-0000-000000000001',
      (select jsonb_agg(jsonb_build_object('weekday', d, 'start', 6, 'end', 22)) from generate_series(0, 6) d),
      (select jsonb_agg(jsonb_build_object('weekday', d, 'start', 6, 'end', 17, 'rate', 200)) from generate_series(0, 6) d))$$,
  'a schedule with pricing gaps can be saved while the court is inactive');
select is((select count(*)::int from public.court_pricing_gaps('c0000000-0000-0000-0000-000000000001')), 35,
  'court_pricing_gaps lists every open hour without a rate');
select throws_ok(
  $$update public.courts set is_active = true where id = 'c0000000-0000-0000-0000-000000000001'$$,
  '23514', null, 'a court with pricing gaps cannot be made active');

-- Court 2: 24/7 with three rate bands (day, night, late night).
select lives_ok(
  $$select public.set_court_schedule('c0000000-0000-0000-0000-000000000002',
      (select jsonb_agg(jsonb_build_object('weekday', d, 'start', 0, 'end', 24)) from generate_series(0, 6) d),
      (select jsonb_agg(x) from generate_series(0, 6) d, lateral (values
          (jsonb_build_object('weekday', d, 'start', 0, 'end', 6, 'rate', 250)),
          (jsonb_build_object('weekday', d, 'start', 6, 'end', 17, 'rate', 200)),
          (jsonb_build_object('weekday', d, 'start', 17, 'end', 24, 'rate', 300, 'label', 'Night'))) v(x)))$$,
  'a 24/7 schedule with day/night rates saves');
select is((select count(*)::int from public.court_pricing_gaps('c0000000-0000-0000-0000-000000000002')), 0,
  'a fully priced 24/7 court has no gaps');
select lives_ok(
  $$update public.courts set is_active = true where id = 'c0000000-0000-0000-0000-000000000002'$$,
  'a fully priced court can be made active');
select throws_ok(
  $$select public.set_court_schedule('c0000000-0000-0000-0000-000000000002',
      '[{"weekday":0,"start":0,"end":24}]', '[{"weekday":0,"start":0,"end":12,"rate":200}]')$$,
  '23514', null, 'an active court cannot be saved with gaps');

-- Copy court 2's schedule onto court 1, which fixes its gaps.
select lives_ok(
  $$select public.copy_court_schedule('c0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001')$$,
  'an owner can copy hours and rates between their courts');
select is((select count(*)::int from public.court_rate_rules where court_id = 'c0000000-0000-0000-0000-000000000001'), 21,
  'copied rates match the source court');

-- ---------------------------------------------------------------- publishing
select throws_ok(
  $$update public.venues set is_published = true where id = 'b0000000-0000-0000-0000-000000000001'$$,
  '23514', null, 'a venue without a map location cannot be published');
update public.venues set lat = 16.1556, lng = 119.9811 where id = 'b0000000-0000-0000-0000-000000000001';
select lives_ok(
  $$update public.venues set is_published = true where id = 'b0000000-0000-0000-0000-000000000001'$$,
  'a located venue with an active court can be published');

-- ---------------------------------------------------------------- public access
reset role;
set local role anon;
select set_config('request.jwt.claims', '{}', true);
select is((select count(*)::int from public.venues where id = 'b0000000-0000-0000-0000-000000000001'), 1,
  'the public can see a published venue');
select throws_ok(
  $$select gcash_number from public.venues$$,
  '42501', null, 'the public cannot read GCash details');
select is((select count(*)::int from public.courts where venue_id = 'b0000000-0000-0000-0000-000000000001'), 1,
  'the public sees only active courts');
select is(
  (select row(court_count, min_rate, has_24_7, has_lights)::text from public.venue_summaries where slug = 'a-courts'),
  '(1,200.00,t,f)', 'venue_summaries reports courts, starting rate and 24/7');

select * from finish();
rollback;
