-- Phase 6 tests: notifications created by booking and application events,
-- reminders, RLS on notifications / preferences / push subscriptions.
begin;
create extension if not exists pgtap with schema extensions;

select plan(46);

-- ---------------------------------------------------------------- fixtures
insert into auth.users (id, email, raw_user_meta_data) values
  ('a6000000-0000-0000-0000-000000000001', 'owner-n@example.com', '{"full_name":"Owner N"}'),
  ('a6000000-0000-0000-0000-000000000002', 'pn1@example.com', '{"full_name":"Player N1"}'),
  ('a6000000-0000-0000-0000-000000000003', 'pn2@example.com', '{"full_name":"Player N2"}'),
  ('a6000000-0000-0000-0000-000000000004', 'admin-n@example.com', '{"full_name":"Admin N"}');
update public.profiles set role = 'owner', mobile_number = '+639170000031' where id = 'a6000000-0000-0000-0000-000000000001';
update public.profiles set mobile_number = '+639170000032' where id = 'a6000000-0000-0000-0000-000000000002';
update public.profiles set mobile_number = '+639170000033' where id = 'a6000000-0000-0000-0000-000000000003';
update public.profiles set role = 'admin' where id = 'a6000000-0000-0000-0000-000000000004';

-- Two 24/7 courts at ₱200; venue cutoff 24 hours.
insert into public.venues (id, owner_id, name, slug, address, barangay, lat, lng, contact_number, cancellation_cutoff_hours) values
  ('b6000000-0000-0000-0000-000000000001', 'a6000000-0000-0000-0000-000000000001',
   'Notify Courts', 'notify-courts-6', 'Poblacion, Alaminos City', 'Poblacion', 16.15, 119.98, '+639170000031', 24);
insert into public.courts (id, venue_id, name, bookable_until) values
  ('c6000000-0000-0000-0000-000000000001', 'b6000000-0000-0000-0000-000000000001', 'N1', current_date + 60),
  ('c6000000-0000-0000-0000-000000000002', 'b6000000-0000-0000-0000-000000000001', 'N2', current_date + 60);
insert into public.court_open_hours (court_id, weekday, start_time, end_time)
select c, d, '00:00'::time, '24:00'::time from generate_series(0, 6) d,
  unnest(array['c6000000-0000-0000-0000-000000000001', 'c6000000-0000-0000-0000-000000000002']::uuid[]) c;
insert into public.court_rate_rules (court_id, weekday, start_time, end_time, hourly_rate)
select c, d, '00:00'::time, '24:00'::time, 200 from generate_series(0, 6) d,
  unnest(array['c6000000-0000-0000-0000-000000000001', 'c6000000-0000-0000-0000-000000000002']::uuid[]) c;
update public.courts set is_active = true where venue_id = 'b6000000-0000-0000-0000-000000000001';
update public.venues set is_published = true where id = 'b6000000-0000-0000-0000-000000000001';

create function pg_temp.h(p_hours integer) returns timestamptz language sql as $$
  select date_trunc('hour', now()) + make_interval(hours => p_hours);
$$;
create function pg_temp.act_as(p_uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.bk(p_court uuid, p_start timestamptz) returns uuid language sql security definer as $$
  select id from public.bookings where court_id = p_court and starts_at = p_start
  order by (status in ('pending', 'accepted', 'auto_accepted')) desc, cancelled_at desc nulls first limit 1;
$$;
-- Count notifications regardless of RLS.
create function pg_temp.n(p_user uuid, p_type text) returns integer language sql security definer as $$
  select count(*)::int from public.notifications where user_id = p_user and type::text = p_type;
$$;
create function pg_temp.last(p_user uuid, p_type text) returns public.notifications language sql security definer as $$
  select * from public.notifications where user_id = p_user and type::text = p_type order by created_at desc, id desc limit 1;
$$;

create function pg_temp.title_for(p_booking uuid, p_type text) returns text language sql security definer as $$
  select title from public.notifications where booking_id = p_booking and type::text = p_type;
$$;

-- ---------------------------------------------------------------- preferences and labels
select is(
  (select count(*)::int from public.notification_preferences where user_id = 'a6000000-0000-0000-0000-000000000002' and email_enabled and push_enabled),
  1, 'a new user gets notification preferences with email and push on');

select is(public.booking_time_label('2026-12-15 16:00+08', '2026-12-15 18:00+08'), 'Tue, Dec 15 · 4 PM – 6 PM',
  'time label for a same-day booking');
select is(public.booking_time_label('2026-12-19 23:00+08', '2026-12-20 01:00+08'), 'Sat, Dec 19 · 11 PM – Sun 1 AM',
  'time label for a booking that crosses midnight');

-- ---------------------------------------------------------------- booking events
set local role authenticated;
select pg_temp.act_as('a6000000-0000-0000-0000-000000000002');
select public.create_booking('c6000000-0000-0000-0000-000000000001', pg_temp.h(48), 2, 'pay_at_venue');

select is(pg_temp.n('a6000000-0000-0000-0000-000000000001', 'booking_request'), 1, 'a new request notifies the owner');
select is((pg_temp.last('a6000000-0000-0000-0000-000000000001', 'booking_request')).link,
  '/owner/bookings/' || pg_temp.bk('c6000000-0000-0000-0000-000000000001', pg_temp.h(48)),
  'the request links to the owner booking page');
select ok((pg_temp.last('a6000000-0000-0000-0000-000000000001', 'booking_request')).body like 'Player N1 wants Notify Courts, N1 on %',
  'the request names the player, venue and court');
select is((select count(*)::int from public.notifications), 0, 'the player has no notification for their own request');

select pg_temp.act_as('a6000000-0000-0000-0000-000000000001');
select public.owner_decide_booking(pg_temp.bk('c6000000-0000-0000-0000-000000000001', pg_temp.h(48)), 'accept');
select is(pg_temp.n('a6000000-0000-0000-0000-000000000002', 'booking_accepted'), 1, 'accepting notifies the player');
select is((pg_temp.last('a6000000-0000-0000-0000-000000000002', 'booking_accepted')).link,
  '/bookings/' || pg_temp.bk('c6000000-0000-0000-0000-000000000001', pg_temp.h(48)),
  'the acceptance links to the player booking page');

select pg_temp.act_as('a6000000-0000-0000-0000-000000000002');
select public.create_booking('c6000000-0000-0000-0000-000000000001', pg_temp.h(52), 1, 'pay_at_venue');
select pg_temp.act_as('a6000000-0000-0000-0000-000000000001');
select public.owner_decide_booking(pg_temp.bk('c6000000-0000-0000-0000-000000000001', pg_temp.h(52)), 'reject', 'Court repainting');
select is(pg_temp.n('a6000000-0000-0000-0000-000000000002', 'booking_rejected'), 1, 'rejecting notifies the player');
select ok((pg_temp.last('a6000000-0000-0000-0000-000000000002', 'booking_rejected')).body like '%Reason: Court repainting.',
  'the rejection includes the reason');

-- A request whose 5-minute window ran out.
select pg_temp.act_as('a6000000-0000-0000-0000-000000000002');
select public.create_booking('c6000000-0000-0000-0000-000000000001', pg_temp.h(54), 1, 'gcash_qr');
reset role;
update public.bookings set respond_by = now() - interval '1 minute'
  where id = pg_temp.bk('c6000000-0000-0000-0000-000000000001', pg_temp.h(54));
select public.auto_accept_expired_bookings();
select is(pg_temp.n('a6000000-0000-0000-0000-000000000002', 'booking_auto_accepted'), 1, 'auto-accept notifies the player');
select is(pg_temp.n('a6000000-0000-0000-0000-000000000001', 'booking_auto_accepted'), 1, 'auto-accept notifies the owner');
select is((pg_temp.last('a6000000-0000-0000-0000-000000000001', 'booking_auto_accepted')).title, 'Booking accepted automatically',
  'the owner hears the request timed out');

-- Player cancels a confirmed booking, then withdraws a request.
set local role authenticated;
select pg_temp.act_as('a6000000-0000-0000-0000-000000000002');
select public.player_cancel_booking(pg_temp.bk('c6000000-0000-0000-0000-000000000001', pg_temp.h(54)));
select is((pg_temp.last('a6000000-0000-0000-0000-000000000001', 'booking_cancelled_by_player')).title, 'Booking cancelled by player',
  'a player cancellation notifies the owner');
select public.create_booking('c6000000-0000-0000-0000-000000000001', pg_temp.h(56), 1, 'pay_at_venue');
select public.player_cancel_booking(pg_temp.bk('c6000000-0000-0000-0000-000000000001', pg_temp.h(56)));
-- (Rows made in one transaction share created_at, so look this one up by booking.)
select is(
  pg_temp.title_for(pg_temp.bk('c6000000-0000-0000-0000-000000000001', pg_temp.h(56)), 'booking_cancelled_by_player'),
  'Request withdrawn', 'withdrawing a request tells the owner it was a request');

-- Owner cancels with a reason and note.
select pg_temp.act_as('a6000000-0000-0000-0000-000000000001');
select public.owner_cancel_booking(pg_temp.bk('c6000000-0000-0000-0000-000000000001', pg_temp.h(48)), 'rain', 'Flooded court');
select is((pg_temp.last('a6000000-0000-0000-0000-000000000002', 'booking_cancelled_by_owner')).title, 'Booking cancelled by the venue',
  'an owner cancellation notifies the player');
select ok((pg_temp.last('a6000000-0000-0000-0000-000000000002', 'booking_cancelled_by_owner')).body
  like '%Reason: Rain (Flooded court). Questions? Call +639170000031.',
  'the cancellation includes the reason, note and venue contact');

-- A closure cancels a booking.
select pg_temp.act_as('a6000000-0000-0000-0000-000000000003');
select public.create_booking('c6000000-0000-0000-0000-000000000002', pg_temp.h(60), 1, 'pay_at_venue');
select pg_temp.act_as('a6000000-0000-0000-0000-000000000001');
select public.create_closure('b6000000-0000-0000-0000-000000000001', null, pg_temp.h(59), pg_temp.h(62), 'maintenance');
select is((pg_temp.last('a6000000-0000-0000-0000-000000000003', 'booking_cancelled_by_owner')).title, 'Court closed: booking cancelled',
  'a closure notifies the player whose booking it cancelled');

-- ---------------------------------------------------------------- RLS on notifications
select pg_temp.act_as('a6000000-0000-0000-0000-000000000003');
select is((select count(*)::int from public.notifications), 1, 'a user sees only their own notifications');

select pg_temp.act_as('a6000000-0000-0000-0000-000000000002');
select is((select count(*)::int from public.notifications where read_at is null), 4, 'the player has 4 unread notifications');
update public.notifications set read_at = now() where read_at is null;
select is((select count(*)::int from public.notifications where read_at is null), 0, 'users can mark their notifications read');
select throws_ok($$update public.notifications set title = 'Hacked'$$, '42501', null,
  'users cannot change anything but read_at');
select throws_ok(
  $$insert into public.notifications (user_id, type, title, body) values ('a6000000-0000-0000-0000-000000000002', 'test', 'x', 'y')$$,
  '42501', null, 'users cannot create notifications');
select throws_ok(
  $$select public.notify('a6000000-0000-0000-0000-000000000003', 'test', 'x', 'y')$$,
  '42501', null, 'users cannot call notify()');

select pg_temp.act_as('a6000000-0000-0000-0000-000000000003');
update public.notifications set read_at = now() where user_id = 'a6000000-0000-0000-0000-000000000002';
select is(
  (select count(*)::int from public.notifications n
   where n.user_id = 'a6000000-0000-0000-0000-000000000003' and n.read_at is not null), 0,
  'marking read only touches the caller''s rows');
reset role;
select is((select count(*)::int from public.notifications where user_id = 'a6000000-0000-0000-0000-000000000002' and read_at is null), 0,
  'and another user''s rows are unchanged');

-- ---------------------------------------------------------------- reminders
-- N2 at +2h (booked a day ago, accepted), N1 at +2h (booked just now), N2 at +3h (too early).
set local role authenticated;
select pg_temp.act_as('a6000000-0000-0000-0000-000000000003');
select public.create_booking('c6000000-0000-0000-0000-000000000002', pg_temp.h(2), 1, 'pay_at_venue');
select public.create_booking('c6000000-0000-0000-0000-000000000002', pg_temp.h(3), 1, 'pay_at_venue');
select pg_temp.act_as('a6000000-0000-0000-0000-000000000002');
select public.create_booking('c6000000-0000-0000-0000-000000000001', pg_temp.h(2), 1, 'pay_at_venue');
select pg_temp.act_as('a6000000-0000-0000-0000-000000000001');
select public.owner_decide_booking(pg_temp.bk('c6000000-0000-0000-0000-000000000002', pg_temp.h(2)), 'accept');
select public.owner_decide_booking(pg_temp.bk('c6000000-0000-0000-0000-000000000002', pg_temp.h(3)), 'accept');
select public.owner_decide_booking(pg_temp.bk('c6000000-0000-0000-0000-000000000001', pg_temp.h(2)), 'accept');
reset role;
update public.bookings set created_at = now() - interval '1 day'
  where id in (pg_temp.bk('c6000000-0000-0000-0000-000000000002', pg_temp.h(2)), pg_temp.bk('c6000000-0000-0000-0000-000000000002', pg_temp.h(3)));

select is(public.send_booking_reminders(), 1, 'one booking is due a reminder');
select is((pg_temp.last('a6000000-0000-0000-0000-000000000003', 'booking_reminder')).booking_id,
  pg_temp.bk('c6000000-0000-0000-0000-000000000002', pg_temp.h(2)), 'the reminder is for the booking starting within 2 hours');
select is(pg_temp.n('a6000000-0000-0000-0000-000000000002', 'booking_reminder'), 0,
  'a booking made less than 2 hours ahead gets no reminder');
select is(public.send_booking_reminders(), 0, 'reminders are sent only once');

update public.bookings set status = 'cancelled_by_player', cancelled_at = now()
  where id = pg_temp.bk('c6000000-0000-0000-0000-000000000002', pg_temp.h(3));
select is(public.send_booking_reminders(), 0, 'cancelled bookings get no reminder');

-- ---------------------------------------------------------------- owner applications
set local role authenticated;
select pg_temp.act_as('a6000000-0000-0000-0000-000000000003');
select public.submit_owner_application('N2 Courts', '+639170000033', 'Bolaney, Alaminos City');
select is(pg_temp.n('a6000000-0000-0000-0000-000000000004', 'application_submitted'), 1, 'a new application notifies admins');
select pg_temp.act_as('a6000000-0000-0000-0000-000000000004');
select public.approve_owner_application((select id from public.owner_applications where user_id = 'a6000000-0000-0000-0000-000000000003'));
select is((pg_temp.last('a6000000-0000-0000-0000-000000000003', 'application_approved')).link, '/owner',
  'approval notifies the applicant and links to the owner dashboard');

-- ---------------------------------------------------------------- push subscriptions
select pg_temp.act_as('a6000000-0000-0000-0000-000000000002');
select lives_ok($$select public.save_push_subscription('https://push.example.com/abc', 'key', 'auth', 'Test browser')$$,
  'a user can save a push subscription');
select is((select count(*)::int from public.push_subscriptions), 1, 'and sees it');
select throws_ok($$select public.save_push_subscription('http://push.example.com/abc', 'key', 'auth')$$, '22023', null,
  'push endpoints must be https');
select throws_ok(
  $$insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values ('a6000000-0000-0000-0000-000000000002', 'https://x.example.com', 'k', 'a')$$,
  '42501', null, 'subscriptions are saved only through the RPC');

select pg_temp.act_as('a6000000-0000-0000-0000-000000000003');
select public.save_push_subscription('https://push.example.com/abc', 'key2', 'auth2');
select is((select count(*)::int from public.push_subscriptions), 1, 'the same browser moves to whoever signs in there');
select pg_temp.act_as('a6000000-0000-0000-0000-000000000002');
select is((select count(*)::int from public.push_subscriptions), 0, 'and the previous user no longer has it');

select pg_temp.act_as('a6000000-0000-0000-0000-000000000003');
delete from public.push_subscriptions;
select is((select count(*)::int from public.push_subscriptions), 0, 'users can remove their subscriptions');

-- ---------------------------------------------------------------- preferences
select pg_temp.act_as('a6000000-0000-0000-0000-000000000002');
update public.notification_preferences set email_enabled = false;
select is((select email_enabled from public.notification_preferences), false, 'users can turn email off');
select is((select count(*)::int from public.notification_preferences), 1, 'users see only their own preferences');
reset role;
select is((select email_enabled from public.notification_preferences where user_id = 'a6000000-0000-0000-0000-000000000003'), true,
  'other users'' preferences are unchanged');

-- ---------------------------------------------------------------- test notification
set local role authenticated;
select pg_temp.act_as('a6000000-0000-0000-0000-000000000002');
select lives_ok($$select public.send_test_notification()$$, 'users can send themselves a test notification');
select throws_ok($$select public.send_test_notification()$$, 'P0001', null, 'tests are rate-limited');

select * from finish();
rollback;
