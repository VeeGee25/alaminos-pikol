-- Taking back a "paid": rejected proofs stay rejected, the player is told,
-- and paying clears a no-show.
begin;
create extension if not exists pgtap with schema extensions;

select plan(6);

-- ---------------------------------------------------------------- fixtures
insert into auth.users (id, email, raw_user_meta_data) values
  ('a7000000-0000-0000-0000-000000000001', 'owner-p@example.com', '{"full_name":"Owner P"}'),
  ('a7000000-0000-0000-0000-000000000002', 'owner-q@example.com', '{"full_name":"Owner Q"}'),
  ('a7000000-0000-0000-0000-000000000003', 'pp1@example.com', '{"full_name":"Player P1"}'),
  ('a7000000-0000-0000-0000-000000000004', 'pp2@example.com', '{"full_name":"Player P2"}');
update public.profiles set role = 'owner', mobile_number = '+639170000041' where id = 'a7000000-0000-0000-0000-000000000001';
update public.profiles set role = 'owner', mobile_number = '+639170000042' where id = 'a7000000-0000-0000-0000-000000000002';
update public.profiles set mobile_number = '+639170000043' where id = 'a7000000-0000-0000-0000-000000000003';
update public.profiles set mobile_number = '+639170000044' where id = 'a7000000-0000-0000-0000-000000000004';

insert into public.venues (id, owner_id, name, slug, address, barangay, lat, lng) values
  ('b7000000-0000-0000-0000-000000000001', 'a7000000-0000-0000-0000-000000000001',
   'Pay Courts', 'pay-courts-7', 'Poblacion, Alaminos City', 'Poblacion', 16.15, 119.98);
insert into public.courts (id, venue_id, name, bookable_until) values
  ('c7000000-0000-0000-0000-000000000001', 'b7000000-0000-0000-0000-000000000001', 'P1', current_date + 60);
insert into public.court_open_hours (court_id, weekday, start_time, end_time)
select 'c7000000-0000-0000-0000-000000000001', d, '00:00'::time, '24:00'::time from generate_series(0, 6) d;
insert into public.court_rate_rules (court_id, weekday, start_time, end_time, hourly_rate)
select 'c7000000-0000-0000-0000-000000000001', d, '00:00'::time, '24:00'::time, 250 from generate_series(0, 6) d;
update public.courts set is_active = true where id = 'c7000000-0000-0000-0000-000000000001';
update public.venues set is_published = true where id = 'b7000000-0000-0000-0000-000000000001';

create function pg_temp.h(p_hours integer) returns timestamptz language sql as $$
  select date_trunc('hour', now()) + make_interval(hours => p_hours);
$$;
create function pg_temp.act_as(p_uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.bk(p_start timestamptz) returns uuid language sql security definer as $$
  select id from public.bookings where court_id = 'c7000000-0000-0000-0000-000000000001' and starts_at = p_start limit 1;
$$;
create function pg_temp.pay(p_id uuid) returns public.bookings language sql security definer as $$
  select * from public.bookings where id = p_id;
$$;
create function pg_temp.told(p_user uuid) returns integer language sql security definer as $$
  select count(*)::int from public.notifications where user_id = p_user and title = 'Payment no longer marked paid';
$$;

-- Player 1: GCash booking A (+48h, moved into the past below), GCash booking C (+50h, stays upcoming).
-- Player 2: pay-at-venue booking B (+49h, moved into the past).
set local role authenticated;
select pg_temp.act_as('a7000000-0000-0000-0000-000000000003');
select public.create_booking('c7000000-0000-0000-0000-000000000001', pg_temp.h(48), 2, 'gcash_qr');
select public.create_booking('c7000000-0000-0000-0000-000000000001', pg_temp.h(50), 1, 'gcash_qr');
select pg_temp.act_as('a7000000-0000-0000-0000-000000000004');
select public.create_booking('c7000000-0000-0000-0000-000000000001', pg_temp.h(52), 1, 'pay_at_venue');
select pg_temp.act_as('a7000000-0000-0000-0000-000000000001');
select public.owner_decide_booking(pg_temp.bk(pg_temp.h(48)), 'accept');
select public.owner_decide_booking(pg_temp.bk(pg_temp.h(50)), 'accept');
select public.owner_decide_booking(pg_temp.bk(pg_temp.h(52)), 'accept');

-- Keep the ids before moving the bookings into the past.
create temp table ids as select
  pg_temp.bk(pg_temp.h(48)) as a, pg_temp.bk(pg_temp.h(52)) as b, pg_temp.bk(pg_temp.h(50)) as c;
grant select on ids to authenticated;
reset role;
update public.bookings set starts_at = starts_at - interval '60 hours', ends_at = ends_at - interval '60 hours'
  where id in ((select a from ids), (select b from ids));

-- Proof files (as the storage service would store them).
insert into storage.objects (bucket_id, name) values
  ('payment-proofs', (select a from ids)::text || '/proof.png'),
  ('payment-proofs', (select c from ids)::text || '/proof.png');

-- A rejected proof, then paid in cash, then taken back.
set local role authenticated;
select pg_temp.act_as('a7000000-0000-0000-0000-000000000003');
select public.submit_payment_proof((select a from ids), 'REF 1', (select a from ids)::text || '/proof.png');
select pg_temp.act_as('a7000000-0000-0000-0000-000000000001');
select public.owner_reject_payment((select a from ids), 'Not received');
select public.owner_confirm_payment((select a from ids));
select public.owner_unmark_payment((select a from ids));
select is((select payment_status::text from pg_temp.pay((select a from ids))), 'unpaid', 'a rejected proof does not come back');
select is(pg_temp.told('a7000000-0000-0000-0000-000000000003'), 1,
  'the player is told');

-- A confirmed proof, taken back, returns to review.
select pg_temp.act_as('a7000000-0000-0000-0000-000000000003');
select public.submit_payment_proof((select a from ids), 'REF 2', (select a from ids)::text || '/proof.png');
select pg_temp.act_as('a7000000-0000-0000-0000-000000000001');
select public.owner_confirm_payment((select a from ids));
select public.owner_unmark_payment((select a from ids));
select is((select payment_status::text from pg_temp.pay((select a from ids))), 'proof_submitted', 'a confirmed proof returns to review');
select is(pg_temp.told('a7000000-0000-0000-0000-000000000003'), 2,
  'the player is told again');

-- Paying a no-show clears it.
select public.owner_mark_no_show((select b from ids), true);
select public.owner_confirm_payment((select b from ids));
select is((select is_no_show from pg_temp.pay((select b from ids))), false, 'paid is not a no-show');
select is((select payment_status::text from pg_temp.pay((select b from ids))), 'paid', 'and it is paid');

select * from finish();
rollback;
