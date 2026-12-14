-- Venue-wide hours, rates and booking window.
begin;
create extension if not exists pgtap with schema extensions;

select plan(12);

insert into auth.users (id, email, raw_user_meta_data) values
  ('ae000000-0000-0000-0000-000000000001', 'own14@example.com', '{"full_name":"Vera Owner"}'),
  ('ae000000-0000-0000-0000-000000000002', 'other14@example.com', '{"full_name":"Oscar Other"}');
update public.profiles set role = 'owner'
  where id in ('ae000000-0000-0000-0000-000000000001', 'ae000000-0000-0000-0000-000000000002');

insert into public.venues (id, owner_id, name, slug, address, barangay, lat, lng) values
  ('be000000-0000-0000-0000-000000000001', 'ae000000-0000-0000-0000-000000000001',
   'Venue Wide', 'venue-wide-14', 'Poblacion, Alaminos City', 'Poblacion', 16.15, 119.98),
  ('be000000-0000-0000-0000-000000000002', 'ae000000-0000-0000-0000-000000000001',
   'Empty Venue', 'empty-venue-14', 'Poblacion, Alaminos City', 'Poblacion', 16.15, 119.98);
insert into public.courts (id, venue_id, name) values
  ('ce000000-0000-0000-0000-000000000001', 'be000000-0000-0000-0000-000000000001', 'V1'),
  ('ce000000-0000-0000-0000-000000000002', 'be000000-0000-0000-0000-000000000001', 'V2');

create function pg_temp.hours(p_court uuid) returns bigint language sql security definer as $$
  select count(*) from public.court_open_hours where court_id = p_court;
$$;
create function pg_temp.rates(p_court uuid) returns bigint language sql security definer as $$
  select count(*) from public.court_rate_rules where court_id = p_court;
$$;

set local role authenticated;
set local request.jwt.claims = '{"sub":"ae000000-0000-0000-0000-000000000001","role":"authenticated"}';

select is(
  public.set_venue_schedule('be000000-0000-0000-0000-000000000001',
    '[{"weekday":1,"start":6,"end":22},{"weekday":2,"start":6,"end":22}]',
    '[{"weekday":1,"start":6,"end":22,"rate":200},{"weekday":2,"start":6,"end":22,"rate":250,"label":"Peak"}]'),
  2, 'saving the venue schedule updates both courts');
select is(pg_temp.hours('ce000000-0000-0000-0000-000000000001'), 2::bigint, 'court 1 has the hours');
select is(pg_temp.hours('ce000000-0000-0000-0000-000000000002'), 2::bigint, 'court 2 has the hours');
select is(pg_temp.rates('ce000000-0000-0000-0000-000000000002'), 2::bigint, 'court 2 has the rates');

select throws_ok(
  $$ select public.set_venue_schedule('be000000-0000-0000-0000-000000000002', '[]', '[]') $$,
  '22023', 'Add a court before setting hours and rates.', 'a venue needs a court first');

update public.courts set is_active = true, bookable_until = '2099-01-31'
  where venue_id = 'be000000-0000-0000-0000-000000000001';

select throws_ok(
  $$ select public.set_venue_schedule('be000000-0000-0000-0000-000000000001',
       '[{"weekday":1,"start":6,"end":22}]', '[{"weekday":1,"start":6,"end":12,"rate":200}]') $$,
  '23514', null, 'active courts can''t get open hours without a rate');

-- A new court copies the venue schedule and window, and goes live.
insert into public.courts (id, venue_id, name) values
  ('ce000000-0000-0000-0000-000000000003', 'be000000-0000-0000-0000-000000000001', 'V3');
select is(pg_temp.hours('ce000000-0000-0000-0000-000000000003'), 2::bigint, 'a new court inherits the hours');
select is(pg_temp.rates('ce000000-0000-0000-0000-000000000003'), 2::bigint, 'a new court inherits the rates');
select is((select bookable_until from public.courts where id = 'ce000000-0000-0000-0000-000000000003'),
  '2099-01-31'::date, 'a new court inherits the booking window');
select ok((select is_active from public.courts where id = 'ce000000-0000-0000-0000-000000000003'),
  'a new court is active like the others');

-- The first court of a venue starts empty.
insert into public.courts (id, venue_id, name) values
  ('ce000000-0000-0000-0000-000000000004', 'be000000-0000-0000-0000-000000000002', 'E1');
select is(pg_temp.hours('ce000000-0000-0000-0000-000000000004'), 0::bigint, 'a first court has no hours yet');

set local request.jwt.claims = '{"sub":"ae000000-0000-0000-0000-000000000002","role":"authenticated"}';
select throws_ok(
  $$ select public.set_venue_schedule('be000000-0000-0000-0000-000000000001', '[]', '[]') $$,
  '42501', null, 'another owner can''t edit the venue');

select * from finish();
rollback;
