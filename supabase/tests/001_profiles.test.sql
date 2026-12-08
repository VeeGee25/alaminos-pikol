-- Phase 1 tests: profiles, sign-up trigger, RLS, column privileges and admin RPCs.
begin;
create extension if not exists pgtap with schema extensions;

select plan(16);

-- Fixtures: three auth users (OAuth-style metadata on the first).
insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'ana@example.com',
     '{"full_name": "Ana Reyes", "avatar_url": "https://example.com/ana.png"}'),
  ('22222222-2222-2222-2222-222222222222', 'ben@example.com',
     '{"name": "Ben Cruz", "picture": "https://example.com/ben.png"}'),
  ('33333333-3333-3333-3333-333333333333', 'admin@example.com', '{}');

-- 1–4: trigger creates profiles with defaults and OAuth metadata.
select is((select count(*)::int from public.profiles where id in ('11111111-1111-1111-1111-111111111111','22222222-2222-2222-2222-222222222222','33333333-3333-3333-3333-333333333333')), 3, 'a profile is created for every new auth user');
select is((select role from public.profiles where id = '11111111-1111-1111-1111-111111111111'),
  'player'::public.user_role, 'new users default to player');
select is((select full_name || '|' || avatar_url from public.profiles where id = '11111111-1111-1111-1111-111111111111'),
  'Ana Reyes|https://example.com/ana.png', 'Google-style full_name/avatar_url are copied');
select is((select full_name || '|' || avatar_url from public.profiles where id = '22222222-2222-2222-2222-222222222222'),
  'Ben Cruz|https://example.com/ben.png', 'Facebook-style name/picture are copied');

-- Make user 3 an admin (as the postgres superuser, the way SETUP.md does it).
update public.profiles set role = 'admin' where id = '33333333-3333-3333-3333-333333333333';

-- 5: mobile format check.
select throws_ok(
  $$update public.profiles set mobile_number = '09171234567' where id = '11111111-1111-1111-1111-111111111111'$$,
  '23514', null, 'unnormalized mobile numbers are rejected');

-- Act as Ana.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "11111111-1111-1111-1111-111111111111", "role": "authenticated"}', true);

-- 6–7: RLS on select.
select is((select count(*)::int from public.profiles), 1, 'a player sees only their own profile');
select is_empty(
  $$select 1 from public.profiles where id = '22222222-2222-2222-2222-222222222222'$$,
  'a player cannot read another profile');

-- 8–9: column privileges block self-escalation.
select throws_ok(
  $$update public.profiles set role = 'admin' where id = '11111111-1111-1111-1111-111111111111'$$,
  '42501', null, 'a user cannot change their own role');
select throws_ok(
  $$update public.profiles set is_suspended = true where id = '11111111-1111-1111-1111-111111111111'$$,
  '42501', null, 'a user cannot change their own suspension flag');

-- 10: profile_completed flips when name + mobile are set.
update public.profiles set mobile_number = '+639171234567' where id = '11111111-1111-1111-1111-111111111111';
select ok((select profile_completed from public.profiles where id = '11111111-1111-1111-1111-111111111111'),
  'profile_completed becomes true once full name and mobile are set');

-- 11: a user cannot update someone else's row (RLS filters it out).
update public.profiles set full_name = 'Hacked' where id = '22222222-2222-2222-2222-222222222222';
reset role;
select is((select full_name from public.profiles where id = '22222222-2222-2222-2222-222222222222'),
  'Ben Cruz', 'a user cannot update another user''s profile');

-- 12: non-admins cannot call admin RPCs.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "11111111-1111-1111-1111-111111111111", "role": "authenticated"}', true);
select throws_ok(
  $$select public.admin_set_user_role('22222222-2222-2222-2222-222222222222', 'owner')$$,
  '42501', null, 'a player cannot change roles via RPC');

-- Act as admin.
select set_config('request.jwt.claims', '{"sub": "33333333-3333-3333-3333-333333333333", "role": "authenticated"}', true);

-- 13: admin reads every profile.
select is((select count(*)::int from public.profiles where id in ('11111111-1111-1111-1111-111111111111','22222222-2222-2222-2222-222222222222','33333333-3333-3333-3333-333333333333')), 3, 'an admin can read all profiles');

-- 14–15: admin RPCs work.
select lives_ok(
  $$select public.admin_set_user_role('22222222-2222-2222-2222-222222222222', 'owner')$$,
  'an admin can change a user role');
select lives_ok(
  $$select public.admin_set_suspended('22222222-2222-2222-2222-222222222222', true)$$,
  'an admin can suspend a user');

-- 16: admin cannot demote themselves (lockout protection).
select throws_ok(
  $$select public.admin_set_user_role('33333333-3333-3333-3333-333333333333', 'player')$$,
  '42501', null, 'an admin cannot change their own role');

select * from finish();
rollback;
