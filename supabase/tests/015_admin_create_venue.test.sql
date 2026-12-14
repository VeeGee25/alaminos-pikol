-- Admins add venues for owners; nobody else can.
begin;
create extension if not exists pgtap with schema extensions;

select plan(6);

insert into auth.users (id, email) values
  ('af000000-0000-0000-0000-000000000001', 'boss15@example.com'),
  ('af000000-0000-0000-0000-000000000002', 'owner15@example.com'),
  ('af000000-0000-0000-0000-000000000003', 'player15@example.com');
update public.profiles set role = 'admin' where id = 'af000000-0000-0000-0000-000000000001';
update public.profiles set role = 'owner' where id = 'af000000-0000-0000-0000-000000000002';

create function pg_temp.act_as(p_uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.add(p_owner uuid, p_slug text) returns uuid language sql as $$
  select public.admin_create_venue(p_owner, 'Admin Added', p_slug, 'Poblacion', 'Quezon Ave., Alaminos', 16.15, 119.98);
$$;

set local role authenticated;

select pg_temp.act_as('af000000-0000-0000-0000-000000000002');
select throws_ok(
  $$select pg_temp.add('af000000-0000-0000-0000-000000000002', 'by-owner-15')$$,
  '42501', null, 'owners cannot use it');

select pg_temp.act_as('af000000-0000-0000-0000-000000000001');
select lives_ok(
  $$select pg_temp.add('af000000-0000-0000-0000-000000000002', 'for-owner-15')$$,
  'admins add a venue for an owner');
select is(
  (select owner_id from public.venues where slug = 'for-owner-15'),
  'af000000-0000-0000-0000-000000000002'::uuid, 'the venue belongs to the owner');
select is(
  (select is_published from public.venues where slug = 'for-owner-15'),
  false, 'it starts unpublished');
select throws_ok(
  $$select pg_temp.add('af000000-0000-0000-0000-000000000003', 'for-player-15')$$,
  'P0001', null, 'the target must be an owner');

reset role;
set local role anon;
select throws_ok(
  $$select pg_temp.add('af000000-0000-0000-0000-000000000002', 'by-anon-15')$$,
  '42501', null, 'signed-out callers cannot use it');

select * from finish();
rollback;
