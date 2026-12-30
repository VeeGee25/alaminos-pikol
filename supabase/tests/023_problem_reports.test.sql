-- Problem reports: only the server submits, only admins read, and one sender
-- is limited to 5 an hour.
begin;
create extension if not exists pgtap with schema extensions;

select plan(9);

insert into auth.users (id, email, raw_user_meta_data) values
  ('aa000000-0000-0000-0000-000000002301', 'boss23@example.com', '{"full_name":"Bea Boss"}'),
  ('aa000000-0000-0000-0000-000000002302', 'play23@example.com', '{"full_name":"Paula Player"}');
update public.profiles set role = 'admin' where id = 'aa000000-0000-0000-0000-000000002301';

create function pg_temp.act_as(p_uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
$$;

select ok(not has_function_privilege('anon',
  'public.submit_problem_report(text,text,text,uuid,jsonb,text)', 'execute'), 'guests cannot call submit directly');
select ok(not has_function_privilege('authenticated',
  'public.submit_problem_report(text,text,text,uuid,jsonb,text)', 'execute'), 'users cannot call submit directly');
select ok(not has_table_privilege('authenticated', 'public.problem_reports', 'insert'), 'users cannot insert rows');

select lives_ok($$
  select public.submit_problem_report('hash-a', 'The map is blank ' || n, '/map') from generate_series(1, 5) n
$$, 'five reports from one sender are fine');
select throws_ok($$
  select public.submit_problem_report('hash-a', 'One too many', '/map')
$$, 'P0001', null, 'the sixth in an hour is refused');
select is(
  (select count(*) from public.notifications
     where user_id = 'aa000000-0000-0000-0000-000000002301' and type::text = 'problem_reported'),
  5::bigint, 'the admin is told about each one');

set local role authenticated;
select pg_temp.act_as('aa000000-0000-0000-0000-000000002302');
select is((select count(*) from public.problem_reports where sender_hash = 'hash-a'), 0::bigint, 'a player reads none');
select pg_temp.act_as('aa000000-0000-0000-0000-000000002301');
select is((select count(*) from public.problem_reports where sender_hash = 'hash-a'), 5::bigint, 'an admin reads them');
select throws_ok($$ update public.problem_reports set description = 'edited text' $$, '42501', null,
  'an admin can only change resolved_at');

select * from finish();
rollback;
