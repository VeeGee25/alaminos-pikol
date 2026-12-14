-- Who can see reservee names on the court calendar, and what they see.
begin;
create extension if not exists pgtap with schema extensions;

select plan(5);

insert into auth.users (id, email, raw_user_meta_data) values
  ('a1800000-0000-0000-0000-000000000001', 'owner-n@example.com', '{"full_name":"Owner N"}'),
  ('a1800000-0000-0000-0000-000000000002', 'rita@example.com', '{"full_name":"Rita Dela Cruz"}'),
  ('a1800000-0000-0000-0000-000000000003', 'ben@example.com', '{"full_name":"Ben Reyes"}');
update public.profiles set role = 'owner' where id = 'a1800000-0000-0000-0000-000000000001';

insert into public.venues (id, owner_id, name, slug, address, barangay, lat, lng) values
  ('b1800000-0000-0000-0000-000000000001', 'a1800000-0000-0000-0000-000000000001',
   'Name Courts', 'name-courts-18', 'Poblacion, Alaminos City', 'Poblacion', 16.15, 119.98);
insert into public.courts (id, venue_id, name, bookable_until) values
  ('c1800000-0000-0000-0000-000000000001', 'b1800000-0000-0000-0000-000000000001', 'N1', current_date + 60);
insert into public.court_open_hours (court_id, weekday, start_time, end_time)
select 'c1800000-0000-0000-0000-000000000001', d, '00:00'::time, '24:00'::time from generate_series(0, 6) d;
insert into public.court_rate_rules (court_id, weekday, start_time, end_time, hourly_rate)
select 'c1800000-0000-0000-0000-000000000001', d, '00:00'::time, '24:00'::time, 200 from generate_series(0, 6) d;
update public.courts set is_active = true where venue_id = 'b1800000-0000-0000-0000-000000000001';
update public.venues set is_published = true where id = 'b1800000-0000-0000-0000-000000000001';

insert into public.bookings (court_id, booked_by, starts_at, ends_at, hours, price_breakdown, total_amount, status, respond_by, payment_method)
values
  ('c1800000-0000-0000-0000-000000000001', 'a1800000-0000-0000-0000-000000000002',
   '2027-03-01 08:00+08', '2027-03-01 10:00+08', 2, '[]', 400, 'accepted', null, 'pay_at_venue'),
  ('c1800000-0000-0000-0000-000000000001', 'a1800000-0000-0000-0000-000000000003',
   '2027-03-01 12:00+08', '2027-03-01 13:00+08', 1, '[]', 200, 'pending', now() + interval '5 minutes', 'pay_at_venue');
insert into public.external_reservations (court_id, starts_at, ends_at, name)
values ('c1800000-0000-0000-0000-000000000001', '2027-03-01 15:00+08', '2027-03-01 16:00+08', 'Walk In');

create function pg_temp.names() returns text language sql as $$
  select string_agg(to_char(slot_start at time zone 'Asia/Manila', 'HH24') || ' ' || name, ',' order by slot_start)
  from public.get_court_week_names('c1800000-0000-0000-0000-000000000001', '2027-03-01');
$$;

set local role anon;
select throws_ok($$select pg_temp.names()$$, '42501', null, 'visitors cannot ask for names');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"a1800000-0000-0000-0000-000000000003","role":"authenticated"}', true);
select is(pg_temp.names(), '08 Rita,09 Rita,15 Walk In', 'first name for app bookings, outside names as written, nothing for pending requests');
select is(
  (select count(*) from public.profiles where id = 'a1800000-0000-0000-0000-000000000002'), 0::bigint,
  'the profile itself stays private');

reset role;
update public.venues set is_published = false where id = 'b1800000-0000-0000-0000-000000000001';
set local role authenticated;
select throws_ok($$select pg_temp.names()$$, 'P0002', null, 'an unpublished court gives nothing to other players');
select set_config('request.jwt.claims', '{"sub":"a1800000-0000-0000-0000-000000000001","role":"authenticated"}', true);
select is(pg_temp.names(), '08 Rita,09 Rita,15 Walk In', 'its owner still sees them');

select * from finish();
rollback;
