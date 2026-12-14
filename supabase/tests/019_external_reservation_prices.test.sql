-- Reservations taken outside the app are priced from the court's rates.
begin;
create extension if not exists pgtap with schema extensions;

select plan(5);

insert into auth.users (id, email, raw_user_meta_data) values
  ('a1900000-0000-0000-0000-000000000001', 'owner-p@example.com', '{"full_name":"Owner P"}');
update public.profiles set role = 'owner' where id = 'a1900000-0000-0000-0000-000000000001';
insert into public.venues (id, owner_id, name, slug, address, barangay, lat, lng) values
  ('b1900000-0000-0000-0000-000000000001', 'a1900000-0000-0000-0000-000000000001',
   'Price Courts', 'price-courts-19', 'Poblacion, Alaminos City', 'Poblacion', 16.15, 119.98);
insert into public.courts (id, venue_id, name) values
  ('c1900000-0000-0000-0000-000000000001', 'b1900000-0000-0000-0000-000000000001', 'P1');

-- 2027-01-04 is a Monday (weekday 1). 4 PM Manila is 08:00 UTC.
insert into public.external_reservations (id, court_id, starts_at, ends_at, name) values
  ('e1900000-0000-0000-0000-000000000001', 'c1900000-0000-0000-0000-000000000001',
   '2027-01-04 08:00+00', '2027-01-04 10:00+00', 'Before Rates');

select is(
  (select total_amount from public.external_reservations where id = 'e1900000-0000-0000-0000-000000000001'),
  null, 'no price while the court has no rates');

insert into public.court_rate_rules (court_id, weekday, start_time, end_time, hourly_rate) values
  ('c1900000-0000-0000-0000-000000000001', 1, '06:00', '17:00', 150),
  ('c1900000-0000-0000-0000-000000000001', 1, '17:00', '22:00', 250);

select is(
  (select total_amount from public.external_reservations where id = 'e1900000-0000-0000-0000-000000000001'),
  400.00, 'filled once rates are set, hour by hour');

delete from public.court_rate_rules where court_id = 'c1900000-0000-0000-0000-000000000001';
insert into public.court_rate_rules (court_id, weekday, start_time, end_time, hourly_rate) values
  ('c1900000-0000-0000-0000-000000000001', 1, '06:00', '22:00', 300);

select is(
  (select total_amount from public.external_reservations where id = 'e1900000-0000-0000-0000-000000000001'),
  400.00, 'a saved price survives a rate change');

update public.external_reservations set ends_at = '2027-01-04 09:00+00'
  where id = 'e1900000-0000-0000-0000-000000000001';

select is(
  (select total_amount from public.external_reservations where id = 'e1900000-0000-0000-0000-000000000001'),
  300.00, 'priced again when the time changes');

update public.external_reservations set starts_at = '2027-01-04 14:00+00', ends_at = '2027-01-04 15:00+00'
  where id = 'e1900000-0000-0000-0000-000000000001';

select is(
  (select total_amount from public.external_reservations where id = 'e1900000-0000-0000-0000-000000000001'),
  null, 'no price for an hour without a rate');

select * from finish();
rollback;
