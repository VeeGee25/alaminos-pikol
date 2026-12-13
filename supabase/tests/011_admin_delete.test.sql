-- Admin deletes: users are anonymized (history kept), venues are removed or
-- archived, reviews are removed.
begin;
create extension if not exists pgtap with schema extensions;

select plan(36);

-- ---------------------------------------------------------------- fixtures
-- 1 admin, 2 owner (booked venue), 3 player to delete, 4 host, 5 owner (unbooked venue)
insert into auth.users (id, email, raw_user_meta_data) values
  ('ad000000-0000-0000-0000-000000000001', 'boss11@example.com', '{"full_name":"Bea Boss"}'),
  ('ad000000-0000-0000-0000-000000000002', 'venue11@example.com', '{"full_name":"Oscar Owner"}'),
  ('ad000000-0000-0000-0000-000000000003', 'gone11@example.com', '{"full_name":"Gina Gone"}'),
  ('ad000000-0000-0000-0000-000000000004', 'host11@example.com', '{"full_name":"Hana Host"}'),
  ('ad000000-0000-0000-0000-000000000005', 'empty11@example.com', '{"full_name":"Ely Empty"}');
insert into auth.identities (user_id, provider, provider_id, identity_data) values
  ('ad000000-0000-0000-0000-000000000003', 'google', 'google-gina-11', '{"sub":"google-gina-11"}');
update public.profiles set role = 'admin' where id = 'ad000000-0000-0000-0000-000000000001';
update public.profiles set role = 'owner' where id in ('ad000000-0000-0000-0000-000000000002', 'ad000000-0000-0000-0000-000000000005');
update public.profiles set mobile_number = '+639170000113' where id = 'ad000000-0000-0000-0000-000000000003';

insert into public.venues (id, owner_id, name, slug, address, barangay, lat, lng) values
  ('bd000000-0000-0000-0000-000000000001', 'ad000000-0000-0000-0000-000000000002',
   'Delete Test Courts', 'delete-test-courts-11', 'Poblacion, Alaminos City', 'Poblacion', 16.15, 119.98),
  ('bd000000-0000-0000-0000-000000000002', 'ad000000-0000-0000-0000-000000000005',
   'Never Booked Courts', 'never-booked-courts-11', 'Poblacion, Alaminos City', 'Poblacion', 16.15, 119.98);
insert into public.courts (id, venue_id, name, bookable_until) values
  ('cd000000-0000-0000-0000-000000000001', 'bd000000-0000-0000-0000-000000000001', 'A1', current_date + 60),
  ('cd000000-0000-0000-0000-000000000002', 'bd000000-0000-0000-0000-000000000002', 'B1', current_date + 60);

create function pg_temp.act_as(p_uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.notes(p_uid uuid, p_type text) returns bigint language sql security definer as $$
  select count(*) from public.notifications where user_id = p_uid and type::text = p_type;
$$;
create function pg_temp.status(p_id uuid) returns text language sql security definer as $$
  select status::text from public.bookings where id = p_id;
$$;
create function pg_temp.at(p_hours integer) returns timestamptz language sql as $$
  select date_trunc('hour', now()) + make_interval(hours => p_hours);
$$;

-- Gina: a past booking (with a review), an upcoming one, and a spot in Hana's Open Play.
insert into public.bookings
  (id, court_id, booked_by, starts_at, ends_at, hours, price_breakdown, total_amount, status, respond_by,
   payment_method, payment_status)
values
  ('ed000000-0000-0000-0000-000000000001', 'cd000000-0000-0000-0000-000000000001', 'ad000000-0000-0000-0000-000000000003',
   pg_temp.at(-48), pg_temp.at(-47), 1, '[]', 250, 'accepted', pg_temp.at(-48), 'pay_at_venue', 'paid'),
  ('ed000000-0000-0000-0000-000000000002', 'cd000000-0000-0000-0000-000000000001', 'ad000000-0000-0000-0000-000000000003',
   pg_temp.at(48), pg_temp.at(49), 1, '[]', 250, 'accepted', pg_temp.at(48), 'pay_at_venue', 'unpaid'),
  ('ed000000-0000-0000-0000-000000000003', 'cd000000-0000-0000-0000-000000000001', 'ad000000-0000-0000-0000-000000000004',
   pg_temp.at(72), pg_temp.at(74), 2, '[]', 500, 'accepted', pg_temp.at(72), 'pay_at_venue', 'unpaid');
insert into public.reviews (id, venue_id, booking_id, author_id, rating, comment) values
  ('fd000000-0000-0000-0000-000000000001', 'bd000000-0000-0000-0000-000000000001',
   'ed000000-0000-0000-0000-000000000001', 'ad000000-0000-0000-0000-000000000003', 5, 'Great courts');
insert into public.open_play_sessions (id, booking_id, host_id, title, max_players, price_per_person, status) values
  ('0d000000-0000-0000-0000-000000000001', 'ed000000-0000-0000-0000-000000000003',
   'ad000000-0000-0000-0000-000000000004', 'Saturday doubles', 2, 100, 'full');
insert into public.open_play_participants (session_id, user_id) values
  ('0d000000-0000-0000-0000-000000000001', 'ad000000-0000-0000-0000-000000000004'),
  ('0d000000-0000-0000-0000-000000000001', 'ad000000-0000-0000-0000-000000000003');
insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values
  ('ad000000-0000-0000-0000-000000000003', 'https://push.example.com/gina11', 'k', 'a');

-- ---------------------------------------------------------------- only admins
set local role authenticated;
select pg_temp.act_as('ad000000-0000-0000-0000-000000000004');
select throws_ok($$select public.admin_delete_user('ad000000-0000-0000-0000-000000000003')$$,
  '42501', 'Only admins can delete users', 'a player can''t delete users');
select throws_ok($$select public.admin_delete_venue('bd000000-0000-0000-0000-000000000002')$$,
  '42501', 'Only admins can delete venues', 'a player can''t delete venues');
select throws_ok($$select public.admin_delete_review('fd000000-0000-0000-0000-000000000001')$$,
  '42501', 'Only admins can delete reviews', 'a player can''t delete reviews');

select pg_temp.act_as('ad000000-0000-0000-0000-000000000001');
select throws_ok($$select public.admin_delete_user('ad000000-0000-0000-0000-000000000001')$$,
  '42501', 'Admins cannot delete themselves', 'an admin can''t delete themselves');
select throws_ok($$select public.admin_delete_user('ad000000-0000-0000-0000-000000000002')$$,
  'P0001', 'This user still owns venues. Delete their venues first.', 'an owner with venues can''t be deleted');

-- ---------------------------------------------------------------- delete a player
select lives_ok($$select public.admin_delete_user('ad000000-0000-0000-0000-000000000003')$$, 'admin deletes a player');
reset role;

select is(pg_temp.status('ed000000-0000-0000-0000-000000000002'), 'cancelled_by_player', 'the upcoming booking is cancelled');
select is(pg_temp.notes('ad000000-0000-0000-0000-000000000002', 'booking_cancelled_by_player'), 1::bigint,
  'the venue owner is told about the cancellation');
select is(pg_temp.status('ed000000-0000-0000-0000-000000000001'), 'accepted', 'the past booking is untouched');
select is((select booked_by from public.bookings where id = 'ed000000-0000-0000-0000-000000000001'),
  'ad000000-0000-0000-0000-000000000003'::uuid, 'the past booking still belongs to the account');
select ok(exists (select 1 from public.reviews where id = 'fd000000-0000-0000-0000-000000000001'), 'their review stays');
select is(
  (select row(full_name, mobile_number, avatar_url, is_suspended, role::text, deleted_at is not null)::text
   from public.profiles where id = 'ad000000-0000-0000-0000-000000000003'),
  row('Deleted user', null::text, null::text, true, 'player', true)::text,
  'the profile is anonymized and marked deleted');
select is((select email from auth.users where id = 'ad000000-0000-0000-0000-000000000003'), null, 'the email is erased');
select is((select raw_user_meta_data from auth.users where id = 'ad000000-0000-0000-0000-000000000003'), '{}'::jsonb,
  'the sign-up details are erased');
select is((select count(*) from auth.identities where user_id = 'ad000000-0000-0000-0000-000000000003'), 0::bigint,
  'Google/Facebook links are removed');
select is((select count(*) from public.push_subscriptions where user_id = 'ad000000-0000-0000-0000-000000000003'), 0::bigint,
  'push subscriptions are removed');
select is((select count(*) from public.notifications where user_id = 'ad000000-0000-0000-0000-000000000003'), 0::bigint,
  'their notifications are removed');
select ok(
  (select left_at is not null from public.open_play_participants
   where session_id = '0d000000-0000-0000-0000-000000000001' and user_id = 'ad000000-0000-0000-0000-000000000003'),
  'they leave the Open Play session');
select is((select status::text from public.open_play_sessions where id = '0d000000-0000-0000-0000-000000000001'), 'open',
  'the full session opens up again');
select is(pg_temp.notes('ad000000-0000-0000-0000-000000000004', 'open_play_left'), 1::bigint, 'the host is told');

set local role authenticated;
select pg_temp.act_as('ad000000-0000-0000-0000-000000000001');
select is((select count(*) from public.admin_list_users('gina')), 0::bigint, 'deleted users are left out of the list');
select is((select count(*) from public.admin_list_users('Deleted user')), 0::bigint, 'even by their new name');
select lives_ok($$select public.admin_delete_user('ad000000-0000-0000-0000-000000000003')$$, 'deleting again does nothing');

-- ---------------------------------------------------------------- venues
select is(public.admin_delete_venue('bd000000-0000-0000-0000-000000000002', 'Duplicate listing'), 'deleted',
  'a venue that was never booked is deleted outright');
reset role;
select ok(not exists (select 1 from public.venues where id = 'bd000000-0000-0000-0000-000000000002'), 'it is gone');
select ok(not exists (select 1 from public.courts where id = 'cd000000-0000-0000-0000-000000000002'), 'with its courts');
select is(pg_temp.notes('ad000000-0000-0000-0000-000000000005', 'venue_deleted'), 1::bigint, 'its owner is notified');

set local role authenticated;
select pg_temp.act_as('ad000000-0000-0000-0000-000000000001');
select is(public.admin_delete_venue('bd000000-0000-0000-0000-000000000001'), 'archived',
  'a venue with booking history is archived');
reset role;
select is(pg_temp.status('ed000000-0000-0000-0000-000000000003'), 'cancelled_by_owner',
  'its upcoming bookings are cancelled');
select is((select status::text from public.open_play_sessions where id = '0d000000-0000-0000-0000-000000000001'), 'cancelled',
  'and the Open Play on it');
select is(pg_temp.notes('ad000000-0000-0000-0000-000000000004', 'booking_cancelled_by_owner'), 1::bigint,
  'the player is told');
select ok(
  (select deleted_at is not null and is_suspended and not is_published and slug like 'delete-test-courts-11-removed-%'
   from public.venues where id = 'bd000000-0000-0000-0000-000000000001'),
  'the venue is hidden, marked deleted and its slug freed');

set local role authenticated;
select pg_temp.act_as('ad000000-0000-0000-0000-000000000002');
update public.venues set name = 'Back Again' where id = 'bd000000-0000-0000-0000-000000000001';
select pg_temp.act_as('ad000000-0000-0000-0000-000000000001');
select is((select name from public.venues where id = 'bd000000-0000-0000-0000-000000000001'), 'Delete Test Courts',
  'the owner can''t edit an archived venue');
select throws_ok($$select public.admin_set_venue_suspended('bd000000-0000-0000-0000-000000000001', false)$$,
  'P0002', 'Venue not found', 'an archived venue can''t be restored');
select lives_ok($$select public.admin_delete_user('ad000000-0000-0000-0000-000000000002')$$,
  'an owner whose venues are all deleted can be deleted');

-- ---------------------------------------------------------------- reviews
select lives_ok($$select public.admin_delete_review('fd000000-0000-0000-0000-000000000001')$$, 'admin deletes a review');

select * from finish();
rollback;
