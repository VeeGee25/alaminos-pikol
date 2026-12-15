begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

insert into auth.users (id, instance_id, aud, role, email)
select id::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', email
from (values
  ('a0000000-0000-0000-0000-000000000020', 'claim-admin@test.local'),
  ('b0000000-0000-0000-0000-000000000020', 'owner-b@pending.invalid'),
  ('c0000000-0000-0000-0000-000000000020', 'owner-c@pending.invalid')
) as u (id, email);
update public.profiles set role = 'admin' where id = 'a0000000-0000-0000-0000-000000000020';

insert into public.owner_claims (user_id, token_hash, expires_at) values
  ('b0000000-0000-0000-0000-000000000020', 'hash-b', now() + interval '1 day'),
  ('c0000000-0000-0000-0000-000000000020', 'hash-c', now() + interval '1 day');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-0000-0000-000000000020","role":"authenticated"}', true);
select is((select count(*)::int from public.owner_claims), 0, 'an owner cannot read claims');
select throws_ok('delete from public.owner_claims', '42501', null, 'signed-in users cannot write claims');

select set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000020","role":"authenticated"}', true);
select is((select count(*)::int from public.owner_claims), 2, 'an admin reads claims');

set local role anon;
select throws_ok('select * from public.owner_claims', '42501', null, 'visitors cannot read claims');

reset role;
update auth.users set last_sign_in_at = now() where id = 'b0000000-0000-0000-0000-000000000020';
select is((select count(*)::int from public.owner_claims where token_hash = 'hash-b'), 0, 'first sign-in closes the claim');
update public.profiles set deleted_at = now() where id = 'c0000000-0000-0000-0000-000000000020';
select is((select count(*)::int from public.owner_claims where token_hash = 'hash-c'), 0, 'deleting the account closes the claim');

select * from finish();
rollback;
