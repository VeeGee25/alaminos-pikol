-- Open Play management: editing, closing to new players, removing a player.
begin;
create extension if not exists pgtap with schema extensions;

select plan(16);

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

select pg_temp.act_as('a8000000-0000-0000-0000-000000000001');
select public.owner_decide_booking(pg_temp.id('booking'), 'accept');
select pg_temp.act_as('a8000000-0000-0000-0000-000000000003');
insert into ids values ('s', public.create_open_play(pg_temp.id('booking'), 'Doubles mixer', 4, 100));
select pg_temp.act_as('a8000000-0000-0000-0000-000000000004');
select public.join_open_play(pg_temp.id('s'));

select throws_ok(format('select public.update_open_play(%L, %L, 4, 100)', pg_temp.id('s'), 'Hijacked'),
  'P0002', null, 'only the host can edit');
select throws_ok(format('select public.set_open_play_closed(%L, true)', pg_temp.id('s')),
  'P0002', null, 'only the host can close');

select pg_temp.act_as('a8000000-0000-0000-0000-000000000003');
select throws_ok(format('select public.update_open_play(%L, %L, 1, 100)', pg_temp.id('s'), 'Doubles mixer'),
  'P0001', null, 'max players stays in range');
select lives_ok(format('select public.update_open_play(%L, %L, 2, 80)', pg_temp.id('s'), 'Evening doubles'), 'the host edits');
select is((pg_temp.sess(pg_temp.id('s'))).status::text, 'full', 'lowering the limit to the people in fills it');
select is(pg_temp.notes('a8000000-0000-0000-0000-000000000004', 'open_play_updated'), 1, 'players hear of a new price');
select public.update_open_play(pg_temp.id('s'), 'Evening doubles', 4, 80);

select public.set_open_play_closed(pg_temp.id('s'), true);
select is((select state from public.get_open_play(pg_temp.id('s'))), 'closed', 'closed state');
select pg_temp.act_as('a8000000-0000-0000-0000-000000000005');
select is((select count(*)::int from public.list_open_play()), 0, 'closed sessions are not offered');
select throws_ok(format('select public.join_open_play(%L)', pg_temp.id('s')),
  'P0001', 'The host closed this session to new players.', 'no joining while closed');
select pg_temp.act_as('a8000000-0000-0000-0000-000000000004');
select is((select count(*)::int from public.list_open_play()), 1, 'joined players still see it');

select pg_temp.act_as('a8000000-0000-0000-0000-000000000003');
select public.set_open_play_closed(pg_temp.id('s'), false);
select throws_ok(format('select public.remove_open_play_player(%L, %L)', pg_temp.id('s'), 'a8000000-0000-0000-0000-000000000003'),
  'P0001', 'The host can''t be removed.', 'the host stays');
select lives_ok(format('select public.remove_open_play_player(%L, %L)', pg_temp.id('s'), 'a8000000-0000-0000-0000-000000000004'),
  'the host removes a player');
select is(pg_temp.taken(pg_temp.id('s')), 1, 'the spot is free');
select is(pg_temp.notes('a8000000-0000-0000-0000-000000000004', 'open_play_removed'), 1, 'the player is told');
select pg_temp.act_as('a8000000-0000-0000-0000-000000000004');
select throws_ok(format('select public.join_open_play(%L)', pg_temp.id('s')),
  'P0001', 'The host removed you from this session.', 'a removed player can''t rejoin');
select pg_temp.act_as('a8000000-0000-0000-0000-000000000005');
select lives_ok(format('select public.join_open_play(%L)', pg_temp.id('s')), 'others can join');

select * from finish();
rollback;
