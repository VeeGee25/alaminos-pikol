-- Phase 9 tests: who can review what, one review per booking, owner replies,
-- admin hiding, public reads and ratings.
begin;
create extension if not exists pgtap with schema extensions;

select plan(37);

-- ---------------------------------------------------------------- fixtures
insert into auth.users (id, email, raw_user_meta_data) values
  ('a9000000-0000-0000-0000-000000000001', 'owner-v@example.com', '{"full_name":"Owner Vee"}'),
  ('a9000000-0000-0000-0000-000000000002', 'owner-w@example.com', '{"full_name":"Owner Wes"}'),
  ('a9000000-0000-0000-0000-000000000003', 'ra@example.com', '{"full_name":"Rita Alvarez"}'),
  ('a9000000-0000-0000-0000-000000000004', 'rb@example.com', '{"full_name":"Ben Bautista"}'),
  ('a9000000-0000-0000-0000-000000000005', 'admin9@example.com', '{"full_name":"Ada Admin"}');
update public.profiles set role = 'owner', mobile_number = '+639170000091' where id = 'a9000000-0000-0000-0000-000000000001';
update public.profiles set role = 'owner', mobile_number = '+639170000092' where id = 'a9000000-0000-0000-0000-000000000002';
update public.profiles set mobile_number = '+639170000093' where id = 'a9000000-0000-0000-0000-000000000003';
update public.profiles set mobile_number = '+639170000094' where id = 'a9000000-0000-0000-0000-000000000004';
update public.profiles set role = 'admin', mobile_number = '+639170000095' where id = 'a9000000-0000-0000-0000-000000000005';

insert into public.venues (id, owner_id, name, slug, address, barangay, lat, lng) values
  ('b9000000-0000-0000-0000-000000000001', 'a9000000-0000-0000-0000-000000000001',
   'Review Courts', 'review-courts-9', 'Poblacion, Alaminos City', 'Poblacion', 16.15, 119.98);
insert into public.courts (id, venue_id, name, bookable_until) values
  ('c9000000-0000-0000-0000-000000000001', 'b9000000-0000-0000-0000-000000000001', 'R1', current_date + 60);
insert into public.court_open_hours (court_id, weekday, start_time, end_time)
select 'c9000000-0000-0000-0000-000000000001', d, '00:00'::time, '24:00'::time from generate_series(0, 6) d;
insert into public.court_rate_rules (court_id, weekday, start_time, end_time, hourly_rate)
select 'c9000000-0000-0000-0000-000000000001', d, '00:00'::time, '24:00'::time, 200 from generate_series(0, 6) d;
update public.courts set is_active = true where id = 'c9000000-0000-0000-0000-000000000001';
update public.venues set is_published = true where id = 'b9000000-0000-0000-0000-000000000001';

create function pg_temp.h(p_hours integer) returns timestamptz language sql as $$
  select date_trunc('hour', now()) + make_interval(hours => p_hours);
$$;
create function pg_temp.act_as(p_uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.bk(p_start timestamptz) returns uuid language sql security definer as $$
  select id from public.bookings where court_id = 'c9000000-0000-0000-0000-000000000001' and starts_at = p_start
  order by created_at desc limit 1;
$$;
create function pg_temp.rev(p_booking uuid) returns public.reviews language sql security definer as $$
  select * from public.reviews where booking_id = p_booking;
$$;

create temp table ids (k text primary key, v uuid);
grant select, insert on ids to authenticated, anon;
create function pg_temp.id(p_k text) returns uuid language sql as $$ select v from ids where k = p_k; $$;

-- Rita: played (+48h, moved to the past), upcoming (+50h), cancelled (+54h, moved to the past).
-- Ben: no-show (+52h, moved to the past). Owner Vee: own Open Play (+56h, moved to the past).
set local role authenticated;
select pg_temp.act_as('a9000000-0000-0000-0000-000000000003');
select public.create_booking('c9000000-0000-0000-0000-000000000001', pg_temp.h(48), 1, 'pay_at_venue');
select public.create_booking('c9000000-0000-0000-0000-000000000001', pg_temp.h(50), 1, 'pay_at_venue');
select public.create_booking('c9000000-0000-0000-0000-000000000001', pg_temp.h(54), 1, 'pay_at_venue');
select pg_temp.act_as('a9000000-0000-0000-0000-000000000004');
select public.create_booking('c9000000-0000-0000-0000-000000000001', pg_temp.h(52), 1, 'pay_at_venue');
select pg_temp.act_as('a9000000-0000-0000-0000-000000000001');
select public.owner_decide_booking(pg_temp.bk(pg_temp.h(48)), 'accept');
select public.owner_decide_booking(pg_temp.bk(pg_temp.h(50)), 'accept');
select public.owner_decide_booking(pg_temp.bk(pg_temp.h(52)), 'accept');
select public.owner_decide_booking(pg_temp.bk(pg_temp.h(54)), 'accept');
select public.owner_create_open_play('c9000000-0000-0000-0000-000000000001', pg_temp.h(56), 1, 'Owner game', 4, 0);
select pg_temp.act_as('a9000000-0000-0000-0000-000000000003');
select public.player_cancel_booking(pg_temp.bk(pg_temp.h(54)));
insert into ids values
  ('played', pg_temp.bk(pg_temp.h(48))), ('upcoming', pg_temp.bk(pg_temp.h(50))),
  ('noshow', pg_temp.bk(pg_temp.h(52))), ('cancelled', pg_temp.bk(pg_temp.h(54))), ('own', pg_temp.bk(pg_temp.h(56)));
reset role;
update public.bookings set starts_at = starts_at - interval '100 hours', ends_at = ends_at - interval '100 hours'
  where id in (pg_temp.id('played'), pg_temp.id('noshow'), pg_temp.id('cancelled'), pg_temp.id('own'));
update public.bookings set is_no_show = true, no_show_marked_at = now() where id = pg_temp.id('noshow');

-- ---------------------------------------------------------------- who can review
set local role authenticated;
select pg_temp.act_as('a9000000-0000-0000-0000-000000000003');
select throws_ok(format('select public.submit_review(%L, 5)', pg_temp.id('upcoming')), 'P0001',
  'You can review the venue after your booking ends.', 'a booking that hasn''t ended can''t be reviewed');
select throws_ok(format('select public.submit_review(%L, 5)', pg_temp.id('cancelled')), 'P0001',
  'Only bookings you played can be reviewed.', 'a cancelled booking can''t be reviewed');
select throws_ok(format('select public.submit_review(%L, 5)', pg_temp.id('noshow')), 'P0002', null,
  'someone else''s booking can''t be reviewed');
select throws_ok(format('select public.submit_review(%L, 6)', pg_temp.id('played')), 'P0001',
  'Choose a rating from 1 to 5 stars.', 'ratings go from 1 to 5');
select throws_ok(format('select public.submit_review(%L, 0)', pg_temp.id('played')), 'P0001', null, 'zero stars is refused');

select pg_temp.act_as('a9000000-0000-0000-0000-000000000004');
select throws_ok(format('select public.submit_review(%L, 1)', pg_temp.id('noshow')), 'P0001',
  'This booking was marked as a no-show, so it can''t be reviewed.', 'no-shows can''t be reviewed');

select pg_temp.act_as('a9000000-0000-0000-0000-000000000001');
select throws_ok(format('select public.submit_review(%L, 5)', pg_temp.id('own')), 'P0001',
  'You can''t review your own venue.', 'owners can''t review their own venue');

select pg_temp.act_as('a9000000-0000-0000-0000-000000000003');
select lives_ok(format('select public.submit_review(%L, 4, %L)', pg_temp.id('played'), '  Great lights, a bit hot at noon.  '),
  'a player reviews a completed booking');
select is((pg_temp.rev(pg_temp.id('played'))).comment, 'Great lights, a bit hot at noon.', 'the comment is trimmed');
select is((pg_temp.rev(pg_temp.id('played'))).venue_id, 'b9000000-0000-0000-0000-000000000001'::uuid, 'the review is for the booking''s venue');
select throws_ok(format('select public.submit_review(%L, 2)', pg_temp.id('played')), 'P0001',
  'You already reviewed this booking.', 'one review per booking');

reset role;
select ok((select body like 'Rita rated Review Courts 4 out of 5: "Great lights%' from public.notifications
  where user_id = 'a9000000-0000-0000-0000-000000000001' and type = 'review_new'),
  'the owner is notified with the rating and comment');
update public.profiles set is_suspended = true where id = 'a9000000-0000-0000-0000-000000000004';
update public.bookings set is_no_show = false where id = pg_temp.id('noshow');
set local role authenticated;
select pg_temp.act_as('a9000000-0000-0000-0000-000000000004');
select throws_ok(format('select public.submit_review(%L, 1)', pg_temp.id('noshow')), '42501', null,
  'suspended players can''t review');

-- ---------------------------------------------------------------- reads
select pg_temp.act_as('a9000000-0000-0000-0000-000000000004');
select is((select count(*)::int from public.reviews), 0, 'other players can''t read review rows');
select pg_temp.act_as('a9000000-0000-0000-0000-000000000003');
select is((select count(*)::int from public.reviews), 1, 'authors read their own reviews');
select pg_temp.act_as('a9000000-0000-0000-0000-000000000002');
select is((select count(*)::int from public.reviews), 0, 'other owners can''t read the rows');
select pg_temp.act_as('a9000000-0000-0000-0000-000000000001');
select is((select count(*)::int from public.reviews), 1, 'the venue owner reads reviews of their venue');

reset role;
select set_config('request.jwt.claims', '', true);
set local role anon;
select throws_ok('select count(*) from public.reviews', '42501', null, 'the public can''t read the table');
select is((select author_first_name from public.get_venue_reviews('b9000000-0000-0000-0000-000000000001')), 'Rita',
  'the public list shows the author''s first name only');
select is((select court_name from public.get_venue_reviews('b9000000-0000-0000-0000-000000000001')), 'R1', 'and the court played');
select is((select avg_rating from public.venue_rating('b9000000-0000-0000-0000-000000000001')), 4.0, 'the average rating');
select is((select review_count from public.venue_summaries where id = 'b9000000-0000-0000-0000-000000000001'), 1,
  'venue cards get the review count');
reset role;

-- ---------------------------------------------------------------- owner replies
set local role authenticated;
select pg_temp.act_as('a9000000-0000-0000-0000-000000000002');
select throws_ok(format('select public.owner_reply_review(%L, %L)', (pg_temp.rev(pg_temp.id('played'))).id, 'Thanks!'),
  'P0002', null, 'other owners can''t reply');
select pg_temp.act_as('a9000000-0000-0000-0000-000000000001');
select throws_ok(format('select public.owner_reply_review(%L, %L)', (pg_temp.rev(pg_temp.id('played'))).id, ' '),
  'P0001', 'Write a reply first.', 'a reply needs text');
select lives_ok(format('select public.owner_reply_review(%L, %L)', (pg_temp.rev(pg_temp.id('played'))).id, 'Thanks! Fans arrive next week.'),
  'the owner replies');
select lives_ok(format('select public.owner_reply_review(%L, %L)', (pg_temp.rev(pg_temp.id('played'))).id, 'Thanks! Fans are installed.'),
  'the owner can edit the reply');
select is((pg_temp.rev(pg_temp.id('played'))).owner_reply, 'Thanks! Fans are installed.', 'there is one reply, the latest');
select isnt((pg_temp.rev(pg_temp.id('played'))).owner_replied_at, null, 'the reply time is kept');
select is((select owner_reply from public.get_venue_reviews('b9000000-0000-0000-0000-000000000001')), 'Thanks! Fans are installed.',
  'the reply is public');

-- ---------------------------------------------------------------- hiding
select throws_ok(format('select public.admin_set_review_hidden(%L, true)', (pg_temp.rev(pg_temp.id('played'))).id),
  '42501', null, 'owners can''t hide reviews');
select pg_temp.act_as('a9000000-0000-0000-0000-000000000005');
select lives_ok(format('select public.admin_set_review_hidden(%L, true)', (pg_temp.rev(pg_temp.id('played'))).id),
  'an admin hides a review');
select is((select count(*)::int from public.get_venue_reviews('b9000000-0000-0000-0000-000000000001')), 0,
  'hidden reviews leave the public list');
select is((select review_count from public.venue_rating('b9000000-0000-0000-0000-000000000001')), 0,
  'hidden reviews don''t count toward the rating');
select is((select avg_rating from public.venue_rating('b9000000-0000-0000-0000-000000000001')), null,
  'no visible reviews means no rating');
select is((pg_temp.rev(pg_temp.id('played'))).hidden_by, 'a9000000-0000-0000-0000-000000000005'::uuid, 'who hid it is recorded');
select lives_ok(format('select public.admin_set_review_hidden(%L, false)', (pg_temp.rev(pg_temp.id('played'))).id),
  'an admin unhides it');
select is((select review_count from public.venue_rating('b9000000-0000-0000-0000-000000000001')), 1, 'it counts again');

select * from finish();
rollback;
