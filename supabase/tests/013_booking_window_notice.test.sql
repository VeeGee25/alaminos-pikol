-- "New dates open" notices when a venue's booking window reaches new months.
begin;
create extension if not exists pgtap with schema extensions;

select plan(10);

insert into auth.users (id, email, raw_user_meta_data) values
  ('af000000-0000-0000-0000-000000000001', 'own13@example.com', '{"full_name":"Olga Owner"}'),
  ('af000000-0000-0000-0000-000000000002', 'p1_13@example.com', '{"full_name":"Pat One"}'),
  ('af000000-0000-0000-0000-000000000003', 'p2_13@example.com', '{"full_name":"Pat Two"}');
update public.profiles set role = 'owner' where id = 'af000000-0000-0000-0000-000000000001';

insert into public.venues (id, owner_id, name, slug, address, barangay, lat, lng) values
  ('bf000000-0000-0000-0000-000000000001', 'af000000-0000-0000-0000-000000000001',
   'Window Courts', 'window-courts-13', 'Poblacion, Alaminos City', 'Poblacion', 16.15, 119.98),
  ('bf000000-0000-0000-0000-000000000002', 'af000000-0000-0000-0000-000000000001',
   'Draft Courts', 'draft-courts-13', 'Poblacion, Alaminos City', 'Poblacion', 16.15, 119.98);
insert into public.courts (id, venue_id, name) values
  ('cf000000-0000-0000-0000-000000000001', 'bf000000-0000-0000-0000-000000000001', 'W1'),
  ('cf000000-0000-0000-0000-000000000002', 'bf000000-0000-0000-0000-000000000001', 'W2'),
  ('cf000000-0000-0000-0000-000000000003', 'bf000000-0000-0000-0000-000000000002', 'D1');
insert into public.court_open_hours (court_id, weekday, start_time, end_time)
select c, d, '00:00'::time, '24:00'::time
from unnest(array['cf000000-0000-0000-0000-000000000001', 'cf000000-0000-0000-0000-000000000002', 'cf000000-0000-0000-0000-000000000003']::uuid[]) c,
     generate_series(0, 6) d;
insert into public.court_rate_rules (court_id, weekday, start_time, end_time, hourly_rate)
select c, d, '00:00'::time, '24:00'::time, 250
from unnest(array['cf000000-0000-0000-0000-000000000001', 'cf000000-0000-0000-0000-000000000002', 'cf000000-0000-0000-0000-000000000003']::uuid[]) c,
     generate_series(0, 6) d;
update public.courts set is_active = true;
update public.venues set is_published = true where id = 'bf000000-0000-0000-0000-000000000001';

create function pg_temp.notices(p_uid uuid) returns bigint language sql security definer as $$
  select count(*) from public.notifications where user_id = p_uid and type::text = 'booking_window_opened';
$$;
create function pg_temp.last_body(p_uid uuid) returns text language sql security definer as $$
  select body from public.notifications where user_id = p_uid and type::text = 'booking_window_opened'
  order by created_at desc, id desc limit 1;
$$;
create function pg_temp.month_end(p_offset integer) returns date language sql as $$
  select (date_trunc('month', (now() at time zone 'Asia/Manila')::date) + make_interval(months => p_offset + 1))::date - 1;
$$;

-- First window: this month and next.
update public.courts set bookable_until = pg_temp.month_end(1) where id = 'cf000000-0000-0000-0000-000000000001';
select is(pg_temp.notices('af000000-0000-0000-0000-000000000002'), 1::bigint, 'every player is notified');
select is(pg_temp.notices('af000000-0000-0000-0000-000000000003'), 1::bigint, 'including the second player');
select is(pg_temp.notices('af000000-0000-0000-0000-000000000001'), 0::bigint, 'the owner is not');
select is(pg_temp.last_body('af000000-0000-0000-0000-000000000002'),
  'Window Courts just opened the booking for the months of '
    || public.month_list_label(array[pg_temp.month_end(0), pg_temp.month_end(1)]) || '.',
  'the notice names both months');
select is((select link from public.notifications where user_id = 'af000000-0000-0000-0000-000000000002' limit 1),
  '/venues/window-courts-13', 'Book now goes to the venue');

-- The second court catching up opens nothing new.
update public.courts set bookable_until = pg_temp.month_end(1) where id = 'cf000000-0000-0000-0000-000000000002';
select is(pg_temp.notices('af000000-0000-0000-0000-000000000002'), 1::bigint, 'a court catching up sends nothing');

-- One more month, venue-wide in one statement: one notice naming only that month.
update public.courts set bookable_until = pg_temp.month_end(2)
  where venue_id = 'bf000000-0000-0000-0000-000000000001';
select is(pg_temp.notices('af000000-0000-0000-0000-000000000002'), 2::bigint, 'opening all courts sends one notice');
select is(pg_temp.last_body('af000000-0000-0000-0000-000000000002'),
  'Window Courts just opened the booking for the month of ' || public.month_list_label(array[pg_temp.month_end(2)]) || '.',
  'it names only the new month');

-- Shortening the window sends nothing.
update public.courts set bookable_until = pg_temp.month_end(0) where id = 'cf000000-0000-0000-0000-000000000001';
select is(pg_temp.notices('af000000-0000-0000-0000-000000000002'), 2::bigint, 'shortening a court sends nothing');

-- A draft venue sends nothing.
update public.courts set bookable_until = pg_temp.month_end(3) where id = 'cf000000-0000-0000-0000-000000000003';
select is(pg_temp.notices('af000000-0000-0000-0000-000000000002'), 2::bigint, 'an unpublished venue sends nothing');

select * from finish();
rollback;
