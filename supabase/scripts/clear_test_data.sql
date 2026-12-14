-- ONE-TIME cleanup before going live. This can't be undone.
-- Not a migration: run it by hand in the Supabase SQL editor, never on a site
-- that has real customers.
--
-- Keeps only what belongs to admin.picklehub@gmail.com and vaguiamoy@gmail.com:
-- the two accounts, their venues (not deleted or sample ones) with courts,
-- hours, rates, photos, closures, Google Sheet link and imported reservations,
-- and the bookings and reviews they made at those venues.
-- Removes every other account and venue, all other bookings and reviews, and
-- all notifications.

-- STEP 1. Run this query on its own. Check every KEEP and DELETE.
with keep as (
  select id from auth.users
  where lower(email) in ('admin.picklehub@gmail.com', 'vaguiamoy@gmail.com')
)
select 'account' as type, coalesce(u.email, p.full_name) as name, p.role::text as detail,
  case when p.id in (select id from keep) then 'KEEP' else 'DELETE' end as action
from public.profiles p
join auth.users u on u.id = p.id
union all
select 'venue', v.name, 'owner: ' || coalesce(o.email, 'deleted account'),
  case when v.owner_id in (select id from keep) and v.deleted_at is null and v.id::text not like '5eed1000-%'
    then 'KEEP' else 'DELETE' end
from public.venues v
left join auth.users o on o.id = v.owner_id
order by type, action desc, name;

-- STEP 2. Then select from "begin" to "commit" and run it.
begin;

create temporary table keep_users on commit drop as
  select id from auth.users
  where lower(email) in ('admin.picklehub@gmail.com', 'vaguiamoy@gmail.com');

-- Stop, changing nothing, unless both accounts exist and one is an admin.
do $$
begin
  if (select count(*) from keep_users) <> 2 then
    raise exception 'One of the two accounts was not found. Nothing was deleted.';
  end if;
  if not exists (select 1 from public.profiles where role = 'admin' and id in (select id from keep_users)) then
    raise exception 'Neither account is an admin. Nothing was deleted.';
  end if;
end;
$$;

create temporary table keep_venues on commit drop as
  select id from public.venues
  where owner_id in (select id from keep_users) and deleted_at is null and id::text not like '5eed1000-%';

create temporary table purge_bookings on commit drop as
  select b.id
  from public.bookings b
  join public.courts c on c.id = b.court_id
  where c.venue_id not in (select id from keep_venues)
     or b.booked_by not in (select id from keep_users);

delete from public.reviews
  where booking_id in (select id from purge_bookings) or author_id not in (select id from keep_users);
delete from public.open_play_participants where user_id not in (select id from keep_users);
delete from public.open_play_sessions
  where booking_id in (select id from purge_bookings) or host_id not in (select id from keep_users);
delete from public.bookings where id in (select id from purge_bookings);
delete from public.venues where id not in (select id from keep_venues);
delete from public.notifications;
update public.owner_applications set reviewed_by = null
  where reviewed_by not in (select id from keep_users);
-- Removing the login also removes the profile, applications and devices.
delete from auth.users where id not in (select id from keep_users);

commit;
