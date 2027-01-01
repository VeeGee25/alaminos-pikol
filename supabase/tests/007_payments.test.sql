-- Phase 7 tests: payment proof, owner confirmation / rejection, no-shows,
-- the player record, notifications and payment-proofs storage access.
begin;
create extension if not exists pgtap with schema extensions;

select plan(41);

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
create function pg_temp.last(p_user uuid, p_type text) returns public.notifications language sql security definer as $$
  select * from public.notifications where user_id = p_user and type::text = p_type order by created_at desc, id desc limit 1;
$$;

-- Both proof notices share this transaction's timestamp, so look for the replacement by title.
create function pg_temp.replaced(p_user uuid) returns text language sql security definer as $$
  select body from public.notifications where user_id = p_user and title = 'Payment proof replaced';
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

-- ---------------------------------------------------------------- labels
select is(public.peso_label(500), '₱500', 'whole pesos have no decimals');
select is(public.peso_label(1250.5), '₱1,250.50', 'centavos show two decimals');

-- ---------------------------------------------------------------- submitting proof
set local role authenticated;
select pg_temp.act_as('a7000000-0000-0000-0000-000000000003');
select throws_ok(format('select public.submit_payment_proof(%L, %L, %L)', (select c from ids), '1234567890123', (select c from ids)::text || '/proof.png'),
  'P0001', 'You can send payment once your booking starts.', 'proof can''t be sent before the booking starts');
select throws_ok(format('select public.submit_payment_proof(%L, %L, %L)', (select a from ids), 'x', (select a from ids)::text || '/proof.png'),
  'P0001', null, 'a reference number is required');
select throws_ok(format('select public.submit_payment_proof(%L, %L, %L)', (select a from ids), '1234567890123', (select a from ids)::text || '/missing.png'),
  'P0001', 'Upload a screenshot of your payment.', 'the screenshot must exist');
select throws_ok(format('select public.submit_payment_proof(%L, %L, %L)', (select a from ids), '1234567890123', (select c from ids)::text || '/proof.png'),
  'P0001', 'Upload a screenshot of your payment.', 'the screenshot must belong to this booking');

select pg_temp.act_as('a7000000-0000-0000-0000-000000000004');
select throws_ok(format('select public.submit_payment_proof(%L, %L, %L)', (select a from ids), '1234567890123', (select a from ids)::text || '/proof.png'),
  'P0002', null, 'another player can''t pay for the booking');
select throws_ok(format('select public.submit_payment_proof(%L, %L, %L)', (select b from ids), '1234567890123', (select b from ids)::text || '/proof.png'),
  'P0001', 'This booking is paid at the venue.', 'pay-at-venue bookings don''t take proof');

select pg_temp.act_as('a7000000-0000-0000-0000-000000000003');
select lives_ok(format('select public.submit_payment_proof(%L, %L, %L)', (select a from ids), ' 1234 5678 90123 ', (select a from ids)::text || '/proof.png'),
  'the player sends proof after the booking starts');
select is((pg_temp.pay((select a from ids))).payment_status, 'proof_submitted'::public.payment_status, 'the payment is waiting for review');
select is((pg_temp.pay((select a from ids))).payment_reference, '1234 5678 90123', 'the reference is stored trimmed');
select ok((pg_temp.last('a7000000-0000-0000-0000-000000000001', 'payment_proof_submitted')).body like 'Player P1 sent ₱500 by GCash%Reference: 1234 5678 90123.%',
  'the owner is notified with the amount and reference');
select lives_ok(format('select public.submit_payment_proof(%L, %L, %L)', (select a from ids), '1234567890123', (select a from ids)::text || '/proof.png'),
  'proof can be replaced until the venue confirms it');
select ok(pg_temp.replaced('a7000000-0000-0000-0000-000000000001') like '%Reference: 1234567890123.%',
  'the owner is told about the new proof');

-- ---------------------------------------------------------------- owner review
select pg_temp.act_as('a7000000-0000-0000-0000-000000000002');
select throws_ok(format('select public.owner_confirm_payment(%L)', (select a from ids)), '42501', null,
  'another owner can''t confirm the payment');

select pg_temp.act_as('a7000000-0000-0000-0000-000000000001');
select throws_ok(format('select public.owner_reject_payment(%L, %L)', (select a from ids), ''), 'P0001', null,
  'rejecting needs a note');
select lives_ok(format('select public.owner_reject_payment(%L, %L)', (select a from ids), 'Amount received was ₱300'),
  'the owner rejects the proof with a note');
select is((pg_temp.pay((select a from ids))).payment_status, 'unpaid'::public.payment_status, 'a rejected proof goes back to unpaid');
select ok((pg_temp.last('a7000000-0000-0000-0000-000000000003', 'payment_rejected')).body like '%Note: Amount received was ₱300.%',
  'the player is told why');

select pg_temp.act_as('a7000000-0000-0000-0000-000000000003');
select lives_ok(format('select public.submit_payment_proof(%L, %L, %L)', (select a from ids), '9999999999999', (select a from ids)::text || '/proof.png'),
  'the player can send proof again');
select is((pg_temp.pay((select a from ids))).payment_note, null, 'resending clears the owner''s note');

select pg_temp.act_as('a7000000-0000-0000-0000-000000000001');
select lives_ok(format('select public.owner_confirm_payment(%L)', (select a from ids)), 'the owner confirms the payment');
select is((pg_temp.pay((select a from ids))).payment_status, 'paid'::public.payment_status, 'the booking is paid');
select is((pg_temp.last('a7000000-0000-0000-0000-000000000003', 'payment_confirmed')).title, 'Payment confirmed',
  'the player is told the payment is confirmed');
select throws_ok(format('select public.owner_reject_payment(%L, %L)', (select a from ids), 'Oops'), 'P0001', null,
  'a paid booking has no proof to reject');

-- A "paid" recorded by mistake can be taken back, and the proof waits for review again.
select lives_ok(format($$select public.owner_unmark_payment(%L)$$, (select a from ids)), $$the owner can take back paid$$);
select is((pg_temp.pay((select a from ids))).payment_status, $$proof_submitted$$::public.payment_status, $$the proof is back in review$$);
select lives_ok(format($$select public.owner_confirm_payment(%L)$$, (select a from ids)), $$it can be confirmed again$$);

-- Cash at the venue: the owner marks it paid directly.
select lives_ok(format('select public.owner_confirm_payment(%L)', (select c from ids)), 'the owner can mark an unpaid booking paid');

-- ---------------------------------------------------------------- no-shows and the player record
select throws_ok(format('select public.owner_mark_no_show(%L)', (select c from ids)), 'P0001',
  'You can mark a no-show after the booking ends.', 'no-show only after the booking ends');
select throws_ok(format('select public.owner_mark_no_show(%L)', (select a from ids)), 'P0001',
  'This booking is paid, so it can''t be a no-show.', 'a paid booking can''t be a no-show');
select lives_ok(format('select public.owner_mark_no_show(%L)', (select b from ids)), 'the owner marks a no-show');
select is((pg_temp.pay((select b from ids))).is_no_show, true, 'the booking is a no-show');
select is((select no_shows from public.player_payment_record('a7000000-0000-0000-0000-000000000004')), 1,
  'the player record counts the no-show');
select lives_ok(format('select public.owner_mark_no_show(%L, false)', (select b from ids)), 'the owner can undo a no-show');
select is((select unpaid_past from public.player_payment_record('a7000000-0000-0000-0000-000000000004')), 1,
  'an unpaid past booking counts as unpaid');

select pg_temp.act_as('a7000000-0000-0000-0000-000000000002');
select throws_ok($$select * from public.player_payment_record('a7000000-0000-0000-0000-000000000004')$$, '42501', null,
  'owners see the record only of players who booked with them');

-- ---------------------------------------------------------------- storage access
select pg_temp.act_as('a7000000-0000-0000-0000-000000000003');
select ok(public.payment_proof_access((select a from ids)::text || '/new.png', true), 'the booker can upload proof for their booking');
select pg_temp.act_as('a7000000-0000-0000-0000-000000000004');
select ok(not public.payment_proof_access((select a from ids)::text || '/new.png', true), 'others can''t upload proof for it');
select is((select count(*)::int from storage.objects where bucket_id = 'payment-proofs'), 0, 'others can''t see the proof');
select pg_temp.act_as('a7000000-0000-0000-0000-000000000001');
select is((select count(*)::int from storage.objects where bucket_id = 'payment-proofs'), 2, 'the venue owner can see the proofs');

select * from finish();
rollback;
