-- Editing and withdrawing a pending owner application.
begin;
create extension if not exists pgtap with schema extensions;

select plan(6);

insert into auth.users (id, email, raw_user_meta_data) values
  ('a2500000-0000-0000-0000-000000000001', 'apply-a@example.com', '{"full_name":"Apply A"}'),
  ('a2500000-0000-0000-0000-000000000002', 'apply-b@example.com', '{"full_name":"Apply B"}');
update public.profiles set mobile_number = '+639170000251' where id = 'a2500000-0000-0000-0000-000000000001';
update public.profiles set mobile_number = '+639170000252' where id = 'a2500000-0000-0000-0000-000000000002';

create function pg_temp.act_as(p_uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
$$;

set local role authenticated;
select pg_temp.act_as('a2500000-0000-0000-0000-000000000001');
select public.submit_owner_application('First Courts', '+639170000251', 'Poblacion, Alaminos City');

select lives_ok(
  $$select public.update_owner_application('Better Courts', '+639170000251', 'Bolaney, Alaminos City')$$,
  'the applicant can edit a pending application');
select is(
  (select business_name from public.owner_applications where user_id = 'a2500000-0000-0000-0000-000000000001'),
  'Better Courts', 'the edit is saved');
select throws_ok(
  $$select public.update_owner_application('X Courts', '+639170000251', 'Poblacion', 'someone-else/a.pdf')$$,
  '42501', 'Invalid document', 'another person''s document is refused');

select pg_temp.act_as('a2500000-0000-0000-0000-000000000002');
select throws_ok(
  $$select public.withdraw_owner_application()$$,
  'P0001', 'This application has already been reviewed', 'nobody else''s application can be withdrawn');

select pg_temp.act_as('a2500000-0000-0000-0000-000000000001');
select lives_ok($$select public.withdraw_owner_application()$$, 'the applicant can withdraw');
select is(
  (select count(*)::int from public.owner_applications where user_id = 'a2500000-0000-0000-0000-000000000001'),
  0, 'the application is gone');

select * from finish();
rollback;
