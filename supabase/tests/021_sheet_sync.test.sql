-- Sheet sync: dirty marking, the lease, and applying sheet changes.
begin;
create extension if not exists pgtap with schema extensions;

select plan(17);

-- ---------------------------------------------------------------- fixtures
insert into auth.users (id, email, raw_user_meta_data) values
  ('a2100000-0000-0000-0000-000000000001', 'owner-s@example.com', '{"full_name":"Owner S"}'),
  ('a2100000-0000-0000-0000-000000000002', 'ps@example.com', '{"full_name":"Player S"}');
update public.profiles set role = 'owner', mobile_number = '+639170000211' where id = 'a2100000-0000-0000-0000-000000000001';
update public.profiles set mobile_number = '+639170000212' where id = 'a2100000-0000-0000-0000-000000000002';

insert into public.venues (id, owner_id, name, slug, address, barangay, lat, lng) values
  ('b2100000-0000-0000-0000-000000000001', 'a2100000-0000-0000-0000-000000000001',
   'Sync Courts', 'sync-courts-21', 'Poblacion, Alaminos City', 'Poblacion', 16.15, 119.98);
insert into public.courts (id, venue_id, name, bookable_until) values
  ('c2100000-0000-0000-0000-000000000001', 'b2100000-0000-0000-0000-000000000001', 'S1', current_date + 60);
insert into public.court_open_hours (court_id, weekday, start_time, end_time)
select 'c2100000-0000-0000-0000-000000000001', d, '00:00'::time, '24:00'::time from generate_series(0, 6) d;
insert into public.court_rate_rules (court_id, weekday, start_time, end_time, hourly_rate)
select 'c2100000-0000-0000-0000-000000000001', d, '00:00'::time, '24:00'::time, 200 from generate_series(0, 6) d;
update public.courts set is_active = true where venue_id = 'b2100000-0000-0000-0000-000000000001';
update public.venues set is_published = true where id = 'b2100000-0000-0000-0000-000000000001';

insert into public.sheet_links (id, venue_id, spreadsheet_id, status, verification_code) values
  ('d2100000-0000-0000-0000-000000000001', 'b2100000-0000-0000-0000-000000000001',
   'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', 'active', 'PIKOL-TEST21');

create function pg_temp.h(p_hours integer) returns timestamptz language sql as $$
  select date_trunc('hour', now()) + make_interval(hours => p_hours);
$$;
create function pg_temp.dirty() returns boolean language sql as $$
  select dirty_at is not null from public.sheet_links where id = 'd2100000-0000-0000-0000-000000000001';
$$;
create function pg_temp.ops(p jsonb) returns text language sql as $$
  select (public.apply_sheet_changes('d2100000-0000-0000-0000-000000000001', p) -> 0 ->> 'result');
$$;
create function pg_temp.op_json(p_op text, p_row text, p_from integer, p_to integer, p_name text) returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object(
    'op', p_op, 'row_id', p_row, 'court_id', 'c2100000-0000-0000-0000-000000000001',
    'starts_at', pg_temp.h(p_from), 'ends_at', pg_temp.h(p_to), 'name', p_name, 'notes', null,
    'synced', jsonb_build_object('cells', jsonb_build_array('1'))));
$$;

-- ---------------------------------------------------------------- dirty marking
select is(pg_temp.dirty(), false, 'a new link is not dirty');

insert into public.external_reservations (court_id, starts_at, ends_at, name)
values ('c2100000-0000-0000-0000-000000000001', pg_temp.h(300), pg_temp.h(301), 'Walk In');
select is(pg_temp.dirty(), true, 'a reservation marks the venue dirty');

update public.sheet_links set dirty_at = null where id = 'd2100000-0000-0000-0000-000000000001';
update public.courts set name = 'S1 renamed' where id = 'c2100000-0000-0000-0000-000000000001';
select is(pg_temp.dirty(), true, 'renaming a court marks it dirty');

update public.sheet_links set dirty_at = null where id = 'd2100000-0000-0000-0000-000000000001';
delete from public.external_reservations where name = 'Walk In';
select is(pg_temp.dirty(), true, 'deleting a reservation marks it dirty');

update public.sheet_links set dirty_at = null where id = 'd2100000-0000-0000-0000-000000000001';
insert into public.bookings (court_id, booked_by, starts_at, ends_at, hours, price_breakdown, total_amount, status, respond_by, payment_method)
values ('c2100000-0000-0000-0000-000000000001', 'a2100000-0000-0000-0000-000000000002',
        pg_temp.h(400), pg_temp.h(401), 1, '[]', 200, 'pending', now() + interval '1 day', 'pay_at_venue');
select is(pg_temp.dirty(), true, 'a booking marks the venue dirty');

-- ---------------------------------------------------------------- the lease
select isnt(public.claim_sheet_sync('d2100000-0000-0000-0000-000000000001'), null, 'the lease is taken');
select is(public.claim_sheet_sync('d2100000-0000-0000-0000-000000000001'), null, 'and cannot be taken twice');

select is(
  public.finish_sheet_sync('d2100000-0000-0000-0000-000000000001', now() - interval '1 hour', null),
  true, 'a change that arrived during the run leaves the venue dirty');
select is(
  public.finish_sheet_sync('d2100000-0000-0000-0000-000000000001', clock_timestamp() + interval '1 second', null),
  false, 'otherwise finishing clears it');
select isnt(public.claim_sheet_sync('d2100000-0000-0000-0000-000000000001'), null, 'finishing released the lease');

-- ---------------------------------------------------------------- applying changes
update public.sheet_links set dirty_at = null where id = 'd2100000-0000-0000-0000-000000000001';
select is(pg_temp.ops(pg_temp.op_json('create', 'e2100000-0000-0000-0000-000000000001', 100, 102, 'Rita')), 'ok', 'a new row is saved');
select is(pg_temp.dirty(), false, 'the sync''s own changes do not mark the venue dirty');
select is(pg_temp.ops(pg_temp.op_json('create', 'e2100000-0000-0000-0000-000000000002', 101, 103, 'Clash')), 'conflict', 'an overlapping row is a conflict');
select is(pg_temp.ops(pg_temp.op_json('update', 'e2100000-0000-0000-0000-000000000001', 100, 103, 'Rita B')), 'ok', 'an edited row updates the reservation');
select is((select name from public.external_reservations where starts_at = pg_temp.h(100)), 'Rita B', 'with the new name');
select is(pg_temp.ops(jsonb_build_array(jsonb_build_object('op', 'delete', 'row_id', 'e2100000-0000-0000-0000-000000000001'))), 'ok', 'a deleted row is processed');
select is((select count(*) from public.external_reservations where starts_at = pg_temp.h(100)), 0::bigint, 'and removes the reservation');

select * from finish();
rollback;
