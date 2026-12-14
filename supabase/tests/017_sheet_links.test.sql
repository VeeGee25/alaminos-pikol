-- Connected sheets: who can touch them, and what an import saves.
begin;
create extension if not exists pgtap with schema extensions;

select plan(13);

insert into auth.users (id, email, raw_user_meta_data) values
  ('a1700000-0000-0000-0000-000000000001', 'owner-s@example.com', '{"full_name":"Owner S"}'),
  ('a1700000-0000-0000-0000-000000000002', 'owner-t@example.com', '{"full_name":"Owner T"}');
update public.profiles set role = 'owner' where id::text like 'a1700000%';

insert into public.venues (id, owner_id, name, slug, address, barangay, lat, lng) values
  ('b1700000-0000-0000-0000-000000000001', 'a1700000-0000-0000-0000-000000000001',
   'Import Courts', 'import-courts-17', 'Poblacion, Alaminos City', 'Poblacion', 16.15, 119.98),
  ('b1700000-0000-0000-0000-000000000002', 'a1700000-0000-0000-0000-000000000002',
   'Other Courts', 'other-courts-17', 'Poblacion, Alaminos City', 'Poblacion', 16.15, 119.98);
insert into public.courts (id, venue_id, name) values
  ('c1700000-0000-0000-0000-000000000001', 'b1700000-0000-0000-0000-000000000001', 'I1'),
  ('c1700000-0000-0000-0000-000000000002', 'b1700000-0000-0000-0000-000000000002', 'O1');
insert into public.sheet_links (id, venue_id, spreadsheet_id, status, verification_code) values
  ('d1700000-0000-0000-0000-000000000001', 'b1700000-0000-0000-0000-000000000001',
   'sheet-for-import-tests-0001', 'active', 'PIKOL-AAAAAA');

create function pg_temp.act_as(p_uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.r(p_row integer, p_court integer, p_from text, p_to text) returns jsonb language sql as $$
  select jsonb_build_object(
    'row_id', 'e1700000-0000-0000-0000-' || lpad(p_row::text, 12, '0'),
    'court_id', 'c1700000-0000-0000-0000-' || lpad(p_court::text, 12, '0'),
    'starts_at', p_from, 'ends_at', p_to, 'name', 'Walk In', 'notes', null);
$$;
create function pg_temp.results(p_rows jsonb) returns text language sql as $$
  select string_agg(x ->> 'result', ',' order by ord)
  from jsonb_array_elements(public.import_sheet_rows('d1700000-0000-0000-0000-000000000001', p_rows))
    with ordinality as t(x, ord);
$$;

select is(
  pg_temp.results(jsonb_build_array(
    pg_temp.r(1, 1, '2027-03-01 08:00+08', '2027-03-01 10:00+08'),
    pg_temp.r(2, 1, '2027-03-01 09:00+08', '2027-03-01 11:00+08'),
    pg_temp.r(3, 2, '2027-03-01 08:00+08', '2027-03-01 09:00+08'),
    pg_temp.r(4, 1, '2027-03-01 12:30+08', '2027-03-01 13:30+08'),
    pg_temp.r(5, 1, '2027-03-01 14:00+08', '2027-03-01 15:00+08'))),
  'imported,conflict,invalid,invalid,imported',
  'each row gets its own result: overlap, another venue''s court, not on the hour');
select is(
  (select count(*) from public.external_reservations where court_id = 'c1700000-0000-0000-0000-000000000001'),
  2::bigint, 'only the good rows are saved');
select is(
  pg_temp.results(jsonb_build_array(pg_temp.r(1, 1, '2027-03-01 08:00+08', '2027-03-01 10:00+08'))),
  'known', 'importing a row again changes nothing');

select lives_ok($$select public.disconnect_sheet('b1700000-0000-0000-0000-000000000001', false)$$, 'disconnect keeping reservations');
insert into public.sheet_links (id, venue_id, spreadsheet_id, status, verification_code) values
  ('d1700000-0000-0000-0000-000000000001', 'b1700000-0000-0000-0000-000000000001',
   'sheet-for-import-tests-0001', 'active', 'PIKOL-BBBBBB');
select is(
  pg_temp.results(jsonb_build_array(pg_temp.r(9, 1, '2027-03-01 08:00+08', '2027-03-01 10:00+08'))),
  'imported', 'after reconnecting, the same reservation is adopted');

-- ---------------------------------------------------------------- access
set local role authenticated;
select pg_temp.act_as('a1700000-0000-0000-0000-000000000001');
select is((select count(*) from public.sheet_links), 1::bigint, 'the owner sees their link');
select throws_ok($$update public.sheet_links set status = 'active'$$, '42501', null, 'the owner cannot mark a link verified');
select throws_ok($$select public.import_sheet_rows('d1700000-0000-0000-0000-000000000001', '[]')$$, '42501', null,
  'the owner cannot call the import directly');
select throws_ok($$select public.disconnect_sheet('b1700000-0000-0000-0000-000000000001', true)$$, '42501', null,
  'nor the disconnect');
select pg_temp.act_as('a1700000-0000-0000-0000-000000000002');
select is((select count(*) from public.sheet_links), 0::bigint, 'another owner does not see it');

reset role;
select lives_ok(
  $$insert into public.sheet_links (venue_id, spreadsheet_id, verification_code)
    values ('b1700000-0000-0000-0000-000000000002', 'sheet-for-import-tests-0001', 'PIKOL-CCCCCC')$$,
  'an unverified link to the same sheet is allowed');
select throws_ok(
  $$update public.sheet_links set status = 'active' where venue_id = 'b1700000-0000-0000-0000-000000000002'$$,
  '23505', null, 'but it cannot be activated while another venue holds the sheet');

select public.disconnect_sheet('b1700000-0000-0000-0000-000000000001', true);
select is(
  (select count(*) from public.external_reservations
   where court_id = 'c1700000-0000-0000-0000-000000000001' and starts_at = '2027-03-01 08:00+08'),
  0::bigint, 'disconnect can remove what was imported');

select * from finish();
rollback;
