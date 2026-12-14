-- Permanently removes venues already deleted from the admin dashboard, together
-- with their courts, bookings, reviews and Open Play. This can't be undone.
-- Not a migration: run it by hand in the Supabase SQL editor.

-- STEP 1. Run this query on its own and check that every venue listed is test data.
select
  v.name,
  v.deleted_at,
  (select count(*) from public.courts c where c.venue_id = v.id) as courts,
  (select count(*) from public.bookings b join public.courts c on c.id = b.court_id where c.venue_id = v.id) as bookings,
  (select count(*) from public.reviews r where r.venue_id = v.id) as reviews
from public.venues v
where v.deleted_at is not null
order by v.deleted_at;

-- STEP 2. Then select from "begin" to "commit" and run it.
begin;

create temporary table purge_bookings on commit drop as
  select b.id
  from public.bookings b
  join public.courts c on c.id = b.court_id
  join public.venues v on v.id = c.venue_id
  where v.deleted_at is not null;

delete from public.reviews where booking_id in (select id from purge_bookings);
delete from public.open_play_sessions where booking_id in (select id from purge_bookings);
delete from public.bookings where id in (select id from purge_bookings);
-- Courts, hours, rates, closures, photos and sheet data go with the venue.
delete from public.venues where deleted_at is not null;

commit;
