-- Local development seed (runs on `supabase db reset`; never pushed to cloud).
-- Two sample owners and 8 sample venues around Alaminos City. Venue names are
-- fictional. Coordinates are approximate.
--
-- Sample logins (password for both: pikol-owner-123)
--   owner1@example.com  · owns 4 venues
--   owner2@example.com  · owns 4 venues

-- ---------------------------------------------------------------- owners
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change
) values
  ('00000000-0000-0000-0000-000000000000', '5eed0000-0000-0000-0000-000000000001', 'authenticated', 'authenticated',
   'owner1@example.com', extensions.crypt('pikol-owner-123', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}', '{"full_name":"Maria Santos"}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', '5eed0000-0000-0000-0000-000000000002', 'authenticated', 'authenticated',
   'owner2@example.com', extensions.crypt('pikol-owner-123', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}', '{"full_name":"Jose Reyes"}', now(), now(), '', '', '', '');

insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
select id::text, id, json_build_object('sub', id::text, 'email', email, 'email_verified', true), 'email', now(), now(), now()
from auth.users where id in ('5eed0000-0000-0000-0000-000000000001', '5eed0000-0000-0000-0000-000000000002');

update public.profiles set role = 'owner', mobile_number = '+639171230001' where id = '5eed0000-0000-0000-0000-000000000001';
update public.profiles set role = 'owner', mobile_number = '+639171230002' where id = '5eed0000-0000-0000-0000-000000000002';

insert into public.owner_applications (user_id, business_name, contact_number, venue_address, status, reviewed_at)
values
  ('5eed0000-0000-0000-0000-000000000001', 'Santos Sports', '+639171230001', 'Poblacion, Alaminos City', 'approved', now()),
  ('5eed0000-0000-0000-0000-000000000002', 'Reyes Courts', '+639171230002', 'Pangapisan, Alaminos City', 'approved', now());

-- ---------------------------------------------------------------- helpers
-- Open hours for a set of weekdays (0 = Sunday).
create function pg_temp.hours(p_court uuid, p_days int[], p_start int, p_end int) returns void language sql as $$
  insert into public.court_open_hours (court_id, weekday, start_time, end_time)
  select p_court, d, public.hour_to_time(p_start), public.hour_to_time(p_end) from unnest(p_days) d;
$$;
-- Rate rule for a set of weekdays.
create function pg_temp.rate(p_court uuid, p_days int[], p_start int, p_end int, p_rate numeric, p_label text default null)
returns void language sql as $$
  insert into public.court_rate_rules (court_id, weekday, start_time, end_time, hourly_rate, label)
  select p_court, d, public.hour_to_time(p_start), public.hour_to_time(p_end), p_rate, p_label from unnest(p_days) d;
$$;

-- ---------------------------------------------------------------- venues
insert into public.venues (
  id, owner_id, name, slug, description, address, barangay, lat, lng, contact_number, amenities,
  gcash_name, gcash_number, cancellation_cutoff_hours, cancellation_policy_note
) values
  ('5eed1000-0000-0000-0000-000000000001', '5eed0000-0000-0000-0000-000000000001',
   'Poblacion Pickle Hub', 'poblacion-pickle-hub',
   'Covered courts in the heart of the city, open around the clock. Paddles and balls for rent at the front desk.',
   'Quezon Avenue, Poblacion, Alaminos City', 'Poblacion', 16.1559, 119.9790, '+639171230001',
   array['parking', 'restrooms', 'paddle_rental', 'ball_rental', 'drinking_water'],
   'Maria Santos', '+639171230001', 24, 'Cancel at least 24 hours before your booking. Late cancellations: please message us.'),
  ('5eed1000-0000-0000-0000-000000000002', '5eed0000-0000-0000-0000-000000000001',
   'Lucap Bayside Courts', 'lucap-bayside-courts',
   'An outdoor court near the Lucap wharf with a sea breeze and evening lights.',
   'Lucap Wharf Road, Lucap, Alaminos City', 'Lucap', 16.1838, 119.9966, '+639171230001',
   array['parking', 'restrooms', 'seating'],
   'Maria Santos', '+639171230001', 12, 'Cancel up to 12 hours before. Rain cancellations are always free.'),
  ('5eed1000-0000-0000-0000-000000000003', '5eed0000-0000-0000-0000-000000000001',
   'Bolaney Sports Center', 'bolaney-sports-center',
   'Two indoor courts with good lighting and air circulation.',
   'National Highway, Bolaney, Alaminos City', 'Bolaney', 16.1695, 119.9722, '+639171230001',
   array['parking', 'restrooms', 'showers', 'paddle_rental', 'canteen'],
   'Maria Santos', '+639171230001', 24, null),
  ('5eed1000-0000-0000-0000-000000000004', '5eed0000-0000-0000-0000-000000000001',
   'Palamis Rec Courts', 'palamis-rec-courts',
   'Budget-friendly outdoor courts for morning and afternoon games.',
   'Barangay Road, Palamis, Alaminos City', 'Palamis', 16.1402, 119.9945, null,
   array['parking', 'seating'],
   null, null, 6, 'Free cancellation up to 6 hours before.'),
  ('5eed1000-0000-0000-0000-000000000005', '5eed0000-0000-0000-0000-000000000002',
   'Pangapisan Pickleball Club', 'pangapisan-pickleball-club',
   'A members-style indoor court open to everyone. After-work sessions on weekdays, all day on weekends.',
   'Purok 3, Pangapisan, Alaminos City', 'Pangapisan', 16.1500, 119.9620, '+639171230002',
   array['restrooms', 'paddle_rental', 'ball_rental', 'wifi'],
   'Jose Reyes', '+639171230002', 24, null),
  ('5eed1000-0000-0000-0000-000000000006', '5eed0000-0000-0000-0000-000000000002',
   'Tangcarang Covered Courts', 'tangcarang-covered-courts',
   'Three covered courts, so rain never stops the game.',
   'Tangcarang Road, Tangcarang, Alaminos City', 'Tangcarang', 16.1290, 119.9850, '+639171230002',
   array['parking', 'restrooms', 'seating', 'drinking_water'],
   'Jose Reyes', '+639171230002', 24, 'Cancel at least a day before.'),
  ('5eed1000-0000-0000-0000-000000000007', '5eed0000-0000-0000-0000-000000000002',
   'San Jose Community Court', 'san-jose-community-court',
   'A lit outdoor community court. Open late on Friday and Saturday nights.',
   'Barangay Hall Compound, San Jose, Alaminos City', 'San Jose', 16.1620, 120.0050, null,
   array['seating'],
   'Jose Reyes', '+639171230002', 3, null),
  ('5eed1000-0000-0000-0000-000000000008', '5eed0000-0000-0000-0000-000000000002',
   'Bued Riverside Courts', 'bued-riverside-courts',
   'Two outdoor courts by the river, shaded in the afternoon.',
   'Riverside Drive, Bued, Alaminos City', 'Bued', 16.1450, 120.0150, '+639171230002',
   array['parking', 'restrooms'],
   null, null, 12, null);

insert into public.venue_photos (venue_id, path, sort_order) values
  ('5eed1000-0000-0000-0000-000000000001', '/images/venue-night-courts.webp', 0),
  ('5eed1000-0000-0000-0000-000000000001', '/images/venue-paddle.webp', 1),
  ('5eed1000-0000-0000-0000-000000000002', '/images/venue-net.webp', 0),
  ('5eed1000-0000-0000-0000-000000000003', '/images/venue-paddle.webp', 0),
  ('5eed1000-0000-0000-0000-000000000004', '/images/owner-court.webp', 0),
  ('5eed1000-0000-0000-0000-000000000005', '/images/open-play.webp', 0),
  ('5eed1000-0000-0000-0000-000000000006', '/images/venue-net.webp', 0),
  ('5eed1000-0000-0000-0000-000000000007', '/images/venue-night-courts.webp', 0),
  ('5eed1000-0000-0000-0000-000000000008', '/images/owner-court.webp', 0);

-- ---------------------------------------------------------------- courts
-- Players can book through the end of next month (Manila time).
insert into public.courts (id, venue_id, name, is_indoor, has_lights, surface, bookable_until)
select c.id, c.venue_id, c.name, c.is_indoor, c.has_lights, c.surface,
       (date_trunc('month', now() at time zone 'Asia/Manila') + interval '2 months' - interval '1 day')::date
from (values
  ('5eed2000-0000-0000-0000-000000000011'::uuid, '5eed1000-0000-0000-0000-000000000001'::uuid, 'Court 1', true, true, 'Acrylic'),
  ('5eed2000-0000-0000-0000-000000000012'::uuid, '5eed1000-0000-0000-0000-000000000001'::uuid, 'Court 2', true, true, 'Acrylic'),
  ('5eed2000-0000-0000-0000-000000000021'::uuid, '5eed1000-0000-0000-0000-000000000002'::uuid, 'Main Court', false, true, 'Concrete'),
  ('5eed2000-0000-0000-0000-000000000031'::uuid, '5eed1000-0000-0000-0000-000000000003'::uuid, 'Court A', true, true, 'Sport tiles'),
  ('5eed2000-0000-0000-0000-000000000032'::uuid, '5eed1000-0000-0000-0000-000000000003'::uuid, 'Court B', true, true, 'Sport tiles'),
  ('5eed2000-0000-0000-0000-000000000041'::uuid, '5eed1000-0000-0000-0000-000000000004'::uuid, 'Court 1', false, false, 'Concrete'),
  ('5eed2000-0000-0000-0000-000000000042'::uuid, '5eed1000-0000-0000-0000-000000000004'::uuid, 'Court 2', false, false, 'Concrete'),
  ('5eed2000-0000-0000-0000-000000000051'::uuid, '5eed1000-0000-0000-0000-000000000005'::uuid, 'Club Court', true, true, 'Acrylic'),
  ('5eed2000-0000-0000-0000-000000000061'::uuid, '5eed1000-0000-0000-0000-000000000006'::uuid, 'Court 1', true, true, 'Acrylic'),
  ('5eed2000-0000-0000-0000-000000000062'::uuid, '5eed1000-0000-0000-0000-000000000006'::uuid, 'Court 2', true, true, 'Acrylic'),
  ('5eed2000-0000-0000-0000-000000000063'::uuid, '5eed1000-0000-0000-0000-000000000006'::uuid, 'Court 3', true, true, 'Acrylic'),
  ('5eed2000-0000-0000-0000-000000000071'::uuid, '5eed1000-0000-0000-0000-000000000007'::uuid, 'Community Court', false, true, 'Concrete'),
  ('5eed2000-0000-0000-0000-000000000081'::uuid, '5eed1000-0000-0000-0000-000000000008'::uuid, 'North Court', false, false, 'Concrete'),
  ('5eed2000-0000-0000-0000-000000000082'::uuid, '5eed1000-0000-0000-0000-000000000008'::uuid, 'South Court', false, false, 'Concrete')
) as c(id, venue_id, name, is_indoor, has_lights, surface);

-- ---------------------------------------------------------------- hours & rates
do $$
declare
  all_days constant int[] := array[0, 1, 2, 3, 4, 5, 6];
  weekdays constant int[] := array[1, 2, 3, 4, 5];
  weekend constant int[] := array[0, 6];
  c uuid;
begin
  -- Poblacion Pickle Hub: 24/7 with three bands (day / night / late night).
  foreach c in array array['5eed2000-0000-0000-0000-000000000011', '5eed2000-0000-0000-0000-000000000012']::uuid[] loop
    perform pg_temp.hours(c, all_days, 0, 24);
    perform pg_temp.rate(c, all_days, 0, 6, 250, 'Late night');
    perform pg_temp.rate(c, all_days, 6, 17, 200, 'Day');
    perform pg_temp.rate(c, all_days, 17, 24, 300, 'Night');
  end loop;

  -- Lucap Bayside: 06–22 with day/night rates.
  c := '5eed2000-0000-0000-0000-000000000021';
  perform pg_temp.hours(c, all_days, 6, 22);
  perform pg_temp.rate(c, all_days, 6, 17, 150, 'Day');
  perform pg_temp.rate(c, all_days, 17, 22, 220, 'Night');

  -- Bolaney Sports Center: 07–23, one flat rate.
  foreach c in array array['5eed2000-0000-0000-0000-000000000031', '5eed2000-0000-0000-0000-000000000032']::uuid[] loop
    perform pg_temp.hours(c, all_days, 7, 23);
    perform pg_temp.rate(c, all_days, 7, 23, 250);
  end loop;

  -- Palamis Rec Courts: daylight only, 06–18.
  foreach c in array array['5eed2000-0000-0000-0000-000000000041', '5eed2000-0000-0000-0000-000000000042']::uuid[] loop
    perform pg_temp.hours(c, all_days, 6, 18);
    perform pg_temp.rate(c, all_days, 6, 18, 120);
  end loop;

  -- Pangapisan Club: weekdays 16–24, weekends 08–24 with a higher weekend rate.
  c := '5eed2000-0000-0000-0000-000000000051';
  perform pg_temp.hours(c, weekdays, 16, 24);
  perform pg_temp.hours(c, weekend, 8, 24);
  perform pg_temp.rate(c, weekdays, 16, 24, 250, 'Weekday');
  perform pg_temp.rate(c, weekend, 8, 24, 300, 'Weekend');

  -- Tangcarang Covered Courts: 06–24 with day/night rates.
  foreach c in array array['5eed2000-0000-0000-0000-000000000061', '5eed2000-0000-0000-0000-000000000062', '5eed2000-0000-0000-0000-000000000063']::uuid[] loop
    perform pg_temp.hours(c, all_days, 6, 24);
    perform pg_temp.rate(c, all_days, 6, 17, 180, 'Day');
    perform pg_temp.rate(c, all_days, 17, 24, 260, 'Night');
  end loop;

  -- San Jose Community Court: 06–22 daily; Friday and Saturday run past
  -- midnight to 02:00 (stored as Fri/Sat 06–24 plus Sat/Sun 00–02).
  c := '5eed2000-0000-0000-0000-000000000071';
  perform pg_temp.hours(c, array[0, 1, 2, 3, 4], 6, 22);
  perform pg_temp.hours(c, array[5, 6], 6, 24);
  perform pg_temp.hours(c, array[6, 0], 0, 2);
  perform pg_temp.rate(c, all_days, 6, 17, 150, 'Day');
  perform pg_temp.rate(c, array[0, 1, 2, 3, 4], 17, 22, 200, 'Night');
  perform pg_temp.rate(c, array[5, 6], 17, 24, 200, 'Night');
  perform pg_temp.rate(c, array[6, 0], 0, 2, 200, 'Late night');

  -- Bued Riverside: 06–21, one flat rate.
  foreach c in array array['5eed2000-0000-0000-0000-000000000081', '5eed2000-0000-0000-0000-000000000082']::uuid[] loop
    perform pg_temp.hours(c, all_days, 6, 21);
    perform pg_temp.rate(c, all_days, 6, 21, 160);
  end loop;
end;
$$;

-- Activate every court (the trigger rejects any with pricing gaps), then publish.
update public.courts set is_active = true where id::text like '5eed2000-%';
update public.venues set is_published = true where id::text like '5eed1000-%';

-- ---------------------------------------------------------------- notifications
-- Point the notification webhook at the local dispatch-notification Edge
-- Function (through the API gateway container). The secret must match
-- NOTIFY_DISPATCH_SECRET in supabase/functions/.env. Cloud setup: docs/SETUP.md.
select vault.create_secret('http://supabase_kong_alaminos-pikol:8000/functions/v1/dispatch-notification', 'notification_dispatch_url');
select vault.create_secret('local-dispatch-secret', 'notification_dispatch_secret');
