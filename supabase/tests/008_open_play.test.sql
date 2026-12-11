-- Phase 8 tests: hosting (player and owner), joining without overfilling,
-- leaving, public reads, the calendar state, the cancellation cascade and
-- reminders for participants.
begin;
create extension if not exists pgtap with schema extensions;

select plan(55);

-- ---------------------------------------------------------------- fixtures
insert into auth.users (id, email, raw_user_meta_data) values
  ('a8000000-0000-0000-0000-000000000001', 'owner-o@example.com', '{"full_name":"Owner Olive"}'),
  ('a8000000-0000-0000-0000-000000000002', 'owner-r@example.com', '{"full_name":"Owner Rex"}'),
  ('a8000000-0000-0000-0000-000000000003', 'host@example.com', '{"full_name":"Hana Host"}'),
  ('a8000000-0000-0000-0000-000000000004', 'j1@example.com', '{"full_name":"Jo One"}'),
  ('a8000000-0000-0000-0000-000000000005', 'j2@example.com', '{"full_name":"Jay Two"}'),
  ('a8000000-0000-0000-0000-000000000006', 'j3@example.com', '{"full_name":"Jen Three"}'),
  ('a8000000-0000-0000-0000-000000000007', 'sus@example.com', '{"full_name":"Sam Suspended"}');
update public.profiles set role = 'owner', mobile_number = '+639170000081' where id = 'a8000000-0000-0000-0000-000000000001';
update public.profiles set role = 'owner', mobile_number = '+639170000082' where id = 'a8000000-0000-0000-0000-000000000002';
update public.profiles set mobile_number = '+639170000083' where id = 'a8000000-0000-0000-0000-000000000003';
update public.profiles set mobile_number = '+639170000084' where id = 'a8000000-0000-0000-0000-000000000004';
update public.profiles set mobile_number = '+639170000085' where id = 'a8000000-0000-0000-0000-000000000005';
update public.profiles set mobile_number = '+639170000086' where id = 'a8000000-0000-0000-0000-000000000006';
update public.profiles set mobile_number = '+639170000087', is_suspended = true where id = 'a8000000-0000-0000-0000-000000000007';

insert into public.venues (id, owner_id, name, slug, address, barangay, lat, lng) values
  ('b8000000-0000-0000-0000-000000000001', 'a8000000-0000-0000-0000-000000000001',
   'Open Courts', 'open-courts-8', 'Poblacion, Alaminos City', 'Poblacion', 16.15, 119.98);
insert into public.courts (id, venue_id, name, bookable_until) values
  ('c8000000-0000-0000-0000-000000000001', 'b8000000-0000-0000-0000-000000000001', 'O1', current_date + 60);
insert into public.court_open_hours (court_id, weekday, start_time, end_time)
select 'c8000000-0000-0000-0000-000000000001', d, '00:00'::time, '24:00'::time from generate_series(0, 6) d;
insert into public.court_rate_rules (court_id, weekday, start_time, end_time, hourly_rate)
select 'c8000000-0000-0000-0000-000000000001', d, '00:00'::time, '24:00'::time, 300 from generate_series(0, 6) d;
update public.courts set is_active = true where id = 'c8000000-0000-0000-0000-000000000001';
update public.venues set is_published = true where id = 'b8000000-0000-0000-0000-000000000001';

create function pg_temp.h(p_hours integer) returns timestamptz language sql as $$
  select date_trunc('hour', now()) + make_interval(hours => p_hours);
$$;
create function pg_temp.act_as(p_uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.bk(p_start timestamptz) returns uuid language sql security definer as $$
  select id from public.bookings where court_id = 'c8000000-0000-0000-0000-000000000001' and starts_at = p_start
  order by created_at desc limit 1;
$$;
create function pg_temp.sess(p_id uuid) returns public.open_play_sessions language sql security definer as $$
  select * from public.open_play_sessions where id = p_id;
$$;
create function pg_temp.taken(p_id uuid) returns integer language sql security definer as $$
  select count(*)::int from public.open_play_participants where session_id = p_id and left_at is null;
$$;
create function pg_temp.notes(p_user uuid, p_type text) returns integer language sql security definer as $$
  select count(*)::int from public.notifications where user_id = p_user and type::text = p_type;
$$;
create function pg_temp.last(p_user uuid, p_type text) returns public.notifications language sql security definer as $$
  select * from public.notifications where user_id = p_user and type::text = p_type order by created_at desc, id desc limit 1;
$$;

create function pg_temp.note_for(p_user uuid, p_type text, p_booking uuid) returns public.notifications
language sql security definer as $$
  select * from public.notifications where user_id = p_user and type::text = p_type and booking_id = p_booking limit 1;
$$;

create temp table ids (k text primary key, v uuid);
grant select, insert on ids to authenticated, anon;
create function pg_temp.id(p_k text) returns uuid language sql as $$ select v from ids where k = p_k; $$;

-- The host books +48h (2 hours); it starts pending.
set local role authenticated;
select pg_temp.act_as('a8000000-0000-0000-0000-000000000003');
select public.create_booking('c8000000-0000-0000-0000-000000000001', pg_temp.h(48), 2, 'gcash_qr');
insert into ids values ('booking', pg_temp.bk(pg_temp.h(48)));

-- ---------------------------------------------------------------- hosting (player)
select throws_ok(format('select public.create_open_play(%L, %L, 4, 100)', pg_temp.id('booking'), 'Doubles mixer'),
  'P0001', 'You can host Open Play once the venue confirms your booking.', 'a pending booking can''t host Open Play');

select pg_temp.act_as('a8000000-0000-0000-0000-000000000001');
select public.owner_decide_booking(pg_temp.id('booking'), 'accept');

select pg_temp.act_as('a8000000-0000-0000-0000-000000000004');
select throws_ok(format('select public.create_open_play(%L, %L, 4, 100)', pg_temp.id('booking'), 'Doubles mixer'),
  'P0002', null, 'someone else''s booking can''t host Open Play');

select pg_temp.act_as('a8000000-0000-0000-0000-000000000003');
select throws_ok(format('select public.create_open_play(%L, %L, 1, 100)', pg_temp.id('booking'), 'Doubles mixer'),
  'P0001', 'Max players must be between 2 and 24, including you.', 'max players counts the host and is at least 2');
select throws_ok(format('select public.create_open_play(%L, %L, 4, 100)', pg_temp.id('booking'), 'ab'),
  'P0001', null, 'a title is required');
select throws_ok(format('select public.create_open_play(%L, %L, 4, -1)', pg_temp.id('booking'), 'Doubles mixer'),
  'P0001', null, 'the price can''t be negative');

insert into ids select 'session', public.create_open_play(pg_temp.id('booking'), ' Doubles mixer ', 3, 150, 'intermediate', 'Bring water');
select isnt(pg_temp.id('session'), null, 'the host opens their confirmed booking');
select is((pg_temp.sess(pg_temp.id('session'))).title, 'Doubles mixer', 'the title is trimmed');
select is(pg_temp.taken(pg_temp.id('session')), 1, 'the host is the first player');
select throws_ok(format('select public.create_open_play(%L, %L, 4, 100)', pg_temp.id('booking'), 'Another one'),
  'P0001', 'This booking already has an Open Play session.', 'one session per booking');

-- ---------------------------------------------------------------- public reads
reset role;
select set_config('request.jwt.claims', '', true);
set local role anon;
select is((select count(*)::int from public.list_open_play() where id = pg_temp.id('session')), 1, 'the public sees the session');
select is((select host_first_name from public.list_open_play() where id = pg_temp.id('session')), 'Hana',
  'the public sees only the host''s first name');
select is((select spots_left from public.get_open_play(pg_temp.id('session'))), 2, 'spots left counts the host');
select is((select host_mobile from public.get_open_play(pg_temp.id('session'))), null, 'the public doesn''t see the host''s mobile');
select is((select count(*)::int from public.list_open_play(p_skill_level => 'beginner') where id = pg_temp.id('session')), 0,
  'the skill filter applies');
select is((select count(*)::int from public.list_open_play(p_date => (pg_temp.h(48) at time zone 'Asia/Manila')::date) where id = pg_temp.id('session')), 1,
  'the date filter uses the Manila date');
select throws_ok(format('select public.join_open_play(%L)', pg_temp.id('session')), '42501', null, 'joining needs an account');
reset role;

-- ---------------------------------------------------------------- joining
set local role authenticated;
select pg_temp.act_as('a8000000-0000-0000-0000-000000000007');
select throws_ok(format('select public.join_open_play(%L)', pg_temp.id('session')), '42501', null, 'suspended players can''t join');

select pg_temp.act_as('a8000000-0000-0000-0000-000000000003');
select throws_ok(format('select public.join_open_play(%L)', pg_temp.id('session')), 'P0001', 'You''re already in this session.',
  'the host is already in');

select pg_temp.act_as('a8000000-0000-0000-0000-000000000004');
select is(public.join_open_play(pg_temp.id('session')), 'open'::public.open_play_status, 'a player joins');
select throws_ok(format('select public.join_open_play(%L)', pg_temp.id('session')), 'P0001', 'You''re already in this session.',
  'joining twice is refused');
select ok((pg_temp.last('a8000000-0000-0000-0000-000000000003', 'open_play_joined')).body like 'Jo joined "Doubles mixer"%1 of 3 spots left.',
  'the host is told who joined and how many spots are left');
select is((select host_mobile from public.get_open_play(pg_temp.id('session'))), '+639170000083', 'people who joined see the host''s mobile');

select pg_temp.act_as('a8000000-0000-0000-0000-000000000005');
select is(public.join_open_play(pg_temp.id('session')), 'full'::public.open_play_status, 'the last spot fills the session');
select is((pg_temp.sess(pg_temp.id('session'))).status, 'full'::public.open_play_status, 'the session is full');
select is(pg_temp.notes('a8000000-0000-0000-0000-000000000003', 'open_play_full'), 1, 'the host is told it''s full');

select pg_temp.act_as('a8000000-0000-0000-0000-000000000006');
select throws_ok(format('select public.join_open_play(%L)', pg_temp.id('session')), 'P0001', 'Sorry, this session just filled up.',
  'a full session can''t be joined');
select is(pg_temp.taken(pg_temp.id('session')), 3, 'the session never overfills');
select is((select count(*)::int from public.list_open_play() where id = pg_temp.id('session')), 0, 'full sessions leave the public list');
select pg_temp.act_as('a8000000-0000-0000-0000-000000000004');
select is((select count(*)::int from public.list_open_play() where id = pg_temp.id('session')), 1, '…but stay listed for people in them');

-- ---------------------------------------------------------------- leaving
select pg_temp.act_as('a8000000-0000-0000-0000-000000000003');
select throws_ok(format('select public.leave_open_play(%L)', pg_temp.id('session')), 'P0001', null, 'the host can''t leave');

select pg_temp.act_as('a8000000-0000-0000-0000-000000000005');
select lives_ok(format('select public.leave_open_play(%L)', pg_temp.id('session')), 'a player leaves');
select is((pg_temp.sess(pg_temp.id('session'))).status, 'open'::public.open_play_status, 'leaving reopens a full session');
select ok((pg_temp.last('a8000000-0000-0000-0000-000000000003', 'open_play_left')).title = 'Jay left your Open Play', 'the host is told who left');
select throws_ok(format('select public.leave_open_play(%L)', pg_temp.id('session')), 'P0001', 'You''re not in this session.',
  'leaving twice is refused');

select pg_temp.act_as('a8000000-0000-0000-0000-000000000006');
select is(public.join_open_play(pg_temp.id('session')), 'full'::public.open_play_status, 'the freed spot can be taken');

-- ---------------------------------------------------------------- roster and calendar
select pg_temp.act_as('a8000000-0000-0000-0000-000000000004');
select throws_ok(format('select * from public.open_play_roster(%L)', pg_temp.id('session')), 'P0002', null,
  'players can''t read the roster');
select pg_temp.act_as('a8000000-0000-0000-0000-000000000003');
select is((select count(*)::int from public.open_play_roster(pg_temp.id('session'))), 3, 'the host sees everyone in the session');

select is(
  (select state || '/' || spots_left from public.get_court_week('c8000000-0000-0000-0000-000000000001', (pg_temp.h(48) at time zone 'Asia/Manila')::date)
   where slot_start = pg_temp.h(49)),
  'open_play/0', 'the calendar shows the Open Play hours with spots left');

-- ---------------------------------------------------------------- hosting (owner)
select pg_temp.act_as('a8000000-0000-0000-0000-000000000002');
select throws_ok(format('select public.owner_create_open_play(%L, %L, 2, %L, 8, 100)', 'c8000000-0000-0000-0000-000000000001', pg_temp.h(72), 'Owner night'),
  '42501', null, 'owners host only on their own courts');

select pg_temp.act_as('a8000000-0000-0000-0000-000000000001');
insert into ids select 'owner_session', public.owner_create_open_play('c8000000-0000-0000-0000-000000000001', pg_temp.h(72), 2, 'Owner night', 8, 100, 'all', null);
insert into ids values ('owner_booking', pg_temp.bk(pg_temp.h(72)));
select is((select status from public.bookings where id = pg_temp.id('owner_booking')), 'accepted'::public.booking_status,
  'the owner''s booking is accepted without approval');
select is((select payment_status from public.bookings where id = pg_temp.id('owner_booking')), 'not_applicable'::public.payment_status,
  'the owner''s booking has no payment');
select is((select count(*)::int from public.notifications where booking_id = pg_temp.id('owner_booking')), 0,
  'the owner gets no booking notifications about their own session');
select throws_ok(format('select public.owner_create_open_play(%L, %L, 1, %L, 8, 100)', 'c8000000-0000-0000-0000-000000000001', pg_temp.h(73), 'Overlap'),
  'P0001', null, 'owner sessions can''t overlap other bookings');

select pg_temp.act_as('a8000000-0000-0000-0000-000000000004');
select is(public.join_open_play(pg_temp.id('owner_session')), 'open'::public.open_play_status, 'players join owner sessions');

-- ---------------------------------------------------------------- cascade
-- The host cancels the court booking → the session is cancelled.
select pg_temp.act_as('a8000000-0000-0000-0000-000000000003');
select public.player_cancel_booking(pg_temp.id('booking'));
select is((pg_temp.sess(pg_temp.id('session'))).status, 'cancelled'::public.open_play_status, 'cancelling the booking cancels the session');
select ok((pg_temp.last('a8000000-0000-0000-0000-000000000004', 'open_play_cancelled')).body like '%The host cancelled the court booking.',
  'participants are told why');
select is(pg_temp.notes('a8000000-0000-0000-0000-000000000006', 'open_play_cancelled'), 1, 'every participant is notified');
select is(pg_temp.notes('a8000000-0000-0000-0000-000000000005', 'open_play_cancelled'), 0, 'people who left aren''t notified');
select is(pg_temp.notes('a8000000-0000-0000-0000-000000000003', 'open_play_cancelled'), 0, 'the host isn''t notified of their own cancellation');

select pg_temp.act_as('a8000000-0000-0000-0000-000000000005');
select throws_ok(format('select public.join_open_play(%L)', pg_temp.id('session')), 'P0001', 'This session was cancelled.',
  'a cancelled session can''t be joined');
select is((select state from public.get_open_play(pg_temp.id('session'))), 'cancelled', 'the session page shows it was cancelled');

-- A closure over the owner's session cancels it too.
select pg_temp.act_as('a8000000-0000-0000-0000-000000000001');
select public.create_closure('b8000000-0000-0000-0000-000000000001', null, pg_temp.h(72), pg_temp.h(74), 'rain', null);
select is((pg_temp.sess(pg_temp.id('owner_session'))).status, 'cancelled'::public.open_play_status, 'a closure cancels the session');
select ok((pg_temp.note_for('a8000000-0000-0000-0000-000000000004', 'open_play_cancelled', pg_temp.id('owner_booking'))).body
    like '%The venue cancelled it (Rain).',
  'participants see the closure reason');

-- ---------------------------------------------------------------- reminders
insert into ids select 'soon_session', public.owner_create_open_play('c8000000-0000-0000-0000-000000000001', pg_temp.h(30), 1, 'Soon', 4, 0, 'all', null);
insert into ids values ('soon_booking', pg_temp.bk(pg_temp.h(30)));
select pg_temp.act_as('a8000000-0000-0000-0000-000000000005');
select public.join_open_play(pg_temp.id('soon_session'));
reset role;
update public.bookings set starts_at = pg_temp.h(2), ends_at = pg_temp.h(3), created_at = now() - interval '1 day'
  where id = pg_temp.id('soon_booking');
select public.send_booking_reminders();
select ok((pg_temp.last('a8000000-0000-0000-0000-000000000005', 'booking_reminder')).link = '/open-play/' || pg_temp.id('soon_session'),
  'participants get the 2-hour reminder, linked to the session');
select is(pg_temp.notes('a8000000-0000-0000-0000-000000000001', 'booking_reminder'), 1, 'the hosting owner gets one reminder');

select * from finish();
rollback;
