-- Phase 9: reviews.
--   * reviews: one per completed booking (ended, confirmed, not a no-show),
--     rating 1–5 plus an optional comment, written only by submit_review
--   * the venue owner posts one public reply per review (and can edit it)
--   * admins hide / unhide reviews; hidden reviews leave the public list and
--     the rating
--   * venue_rating / venue_summaries: average rating and count for cards,
--     venue pages and search
--   * get_venue_reviews: the public list, with the author's first name only
--   * the venue owner is notified of each new review

-- ---------------------------------------------------------------------------
-- Table
-- ---------------------------------------------------------------------------

create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  venue_id uuid not null references public.venues (id) on delete cascade,
  booking_id uuid not null unique references public.bookings (id) on delete restrict,
  author_id uuid not null references public.profiles (id) on delete restrict,
  rating smallint not null check (rating between 1 and 5),
  comment text check (comment is null or char_length(comment) <= 1000),
  owner_reply text check (owner_reply is null or char_length(owner_reply) between 1 and 1000),
  owner_replied_at timestamptz,
  is_hidden boolean not null default false,
  hidden_at timestamptz,
  hidden_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((owner_reply is null) = (owner_replied_at is null))
);

create index reviews_venue_idx on public.reviews (venue_id, created_at desc);
create index reviews_author_idx on public.reviews (author_id);

create trigger reviews_set_updated_at
  before update on public.reviews
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Writing
-- ---------------------------------------------------------------------------

/**
 * Review the venue of a completed booking: the caller's own, ended,
 * confirmed, not a no-show, once per booking. Returns the review id.
 */
create or replace function public.submit_review(p_booking_id uuid, p_rating integer, p_comment text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_b record;
  v_comment text := nullif(btrim(coalesce(p_comment, '')), '');
  v_id uuid;
  v_author text;
begin
  if v_uid is null then
    raise exception 'Log in to write a review.' using errcode = '42501';
  end if;
  if exists (select 1 from public.profiles where id = v_uid and is_suspended) then
    raise exception 'Your account is suspended, so you can''t post reviews right now.' using errcode = '42501';
  end if;

  select b.id, b.booked_by, b.status, b.respond_by, b.ends_at, b.is_no_show, b.starts_at,
         c.name as court_name, ve.id as venue_id, ve.name as venue_name, ve.owner_id
    into v_b
    from public.bookings b
    join public.courts c on c.id = b.court_id
    join public.venues ve on ve.id = c.venue_id
    where b.id = p_booking_id;
  if not found or v_b.booked_by is distinct from v_uid then
    raise exception 'Booking not found.' using errcode = 'P0002';
  end if;
  if v_b.owner_id = v_uid then
    raise exception 'You can''t review your own venue.' using errcode = 'P0001';
  end if;
  if public.effective_booking_status(v_b.status, v_b.respond_by) not in ('accepted', 'auto_accepted') then
    raise exception 'Only bookings you played can be reviewed.' using errcode = 'P0001';
  end if;
  if v_b.ends_at > now() then
    raise exception 'You can review the venue after your booking ends.' using errcode = 'P0001';
  end if;
  if v_b.is_no_show then
    raise exception 'This booking was marked as a no-show, so it can''t be reviewed.' using errcode = 'P0001';
  end if;
  if p_rating is null or p_rating not between 1 and 5 then
    raise exception 'Choose a rating from 1 to 5 stars.' using errcode = 'P0001';
  end if;
  if v_comment is not null and char_length(v_comment) > 1000 then
    raise exception 'Keep the comment under 1,000 characters.' using errcode = 'P0001';
  end if;

  begin
    insert into public.reviews (venue_id, booking_id, author_id, rating, comment)
    values (v_b.venue_id, p_booking_id, v_uid, p_rating, v_comment)
    returning id into v_id;
  exception when unique_violation then
    raise exception 'You already reviewed this booking.' using errcode = 'P0001';
  end;

  select public.first_name(full_name) into v_author from public.profiles where id = v_uid;
  perform public.notify(v_b.owner_id, 'review_new', 'New ' || p_rating::text || '-star review',
    v_author || ' rated ' || v_b.venue_name || ' ' || p_rating::text || ' out of 5'
      || case when v_comment is not null then ': "' || left(v_comment, 200) || case when char_length(v_comment) > 200 then '…' else '' end || '"' else '.' end
      || ' Reply on your reviews page.',
    '/owner/reviews', p_booking_id);
  return v_id;
end;
$$;

/** The venue owner's public reply (one per review; sending again replaces it). */
create or replace function public.owner_reply_review(p_review_id uuid, p_reply text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_venue uuid;
  v_reply text := nullif(btrim(coalesce(p_reply, '')), '');
begin
  select venue_id into v_venue from public.reviews where id = p_review_id for update;
  if not found or not (public.owns_venue(v_venue) or public.is_admin()) then
    raise exception 'Review not found.' using errcode = 'P0002';
  end if;
  if v_reply is null or char_length(v_reply) < 2 then
    raise exception 'Write a reply first.' using errcode = 'P0001';
  end if;
  if char_length(v_reply) > 1000 then
    raise exception 'Keep the reply under 1,000 characters.' using errcode = 'P0001';
  end if;
  update public.reviews set owner_reply = v_reply, owner_replied_at = now() where id = p_review_id;
end;
$$;

/** Admin: hide or unhide a review. */
create or replace function public.admin_set_review_hidden(p_review_id uuid, p_hidden boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Only admins can hide reviews.' using errcode = '42501';
  end if;
  update public.reviews
    set is_hidden = coalesce(p_hidden, true),
        hidden_at = case when coalesce(p_hidden, true) then now() end,
        hidden_by = case when coalesce(p_hidden, true) then auth.uid() end
    where id = p_review_id;
  if not found then
    raise exception 'Review not found.' using errcode = 'P0002';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Reading
-- ---------------------------------------------------------------------------

/** Average rating (one decimal) and count of a venue's visible reviews. */
create or replace function public.venue_rating(p_venue_id uuid)
returns table (avg_rating numeric, review_count integer)
language sql
stable
security definer
set search_path = ''
as $$
  select round(avg(r.rating)::numeric, 1), count(*)::int
  from public.reviews r
  where r.venue_id = p_venue_id and not r.is_hidden;
$$;

/** A venue's visible reviews, newest first. Authors appear by first name only. */
create or replace function public.get_venue_reviews(p_venue_id uuid, p_limit integer default 20, p_offset integer default 0)
returns table (
  id uuid,
  rating smallint,
  comment text,
  author_first_name text,
  court_name text,
  created_at timestamptz,
  owner_reply text,
  owner_replied_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, r.rating, r.comment, public.first_name(p.full_name), c.name, r.created_at, r.owner_reply, r.owner_replied_at
  from public.reviews r
  join public.profiles p on p.id = r.author_id
  join public.bookings b on b.id = r.booking_id
  join public.courts c on c.id = b.court_id
  where r.venue_id = p_venue_id
    and not r.is_hidden
    and (public.venue_is_public(p_venue_id) or public.owns_venue(p_venue_id) or public.is_admin())
  order by r.created_at desc, r.id
  limit least(greatest(coalesce(p_limit, 20), 1), 50)
  offset greatest(coalesce(p_offset, 0), 0);
$$;

-- Ratings on the public listing (new columns go at the end).
create or replace view public.venue_summaries
with (security_invoker = true)
as
select
  v.id,
  v.name,
  v.slug,
  v.barangay,
  v.address,
  v.lat,
  v.lng,
  v.amenities,
  (select count(*) from public.courts c where c.venue_id = v.id and c.is_active)::int as court_count,
  (select min(r.hourly_rate) from public.court_rate_rules r
     join public.courts c on c.id = r.court_id
     where c.venue_id = v.id and c.is_active) as min_rate,
  exists (select 1 from public.courts c where c.venue_id = v.id and c.is_active and c.is_indoor) as has_indoor,
  exists (select 1 from public.courts c where c.venue_id = v.id and c.is_active and not c.is_indoor) as has_outdoor,
  exists (select 1 from public.courts c where c.venue_id = v.id and c.is_active and c.has_lights) as has_lights,
  exists (
    select 1 from public.courts c
    where c.venue_id = v.id and c.is_active
      and (select count(*) from public.court_open_hours h
           where h.court_id = c.id and h.start_time = '00:00' and h.end_time = '24:00') = 7
  ) as has_24_7,
  (select p.path from public.venue_photos p where p.venue_id = v.id order by p.sort_order, p.created_at limit 1) as cover_path,
  v.created_at,
  vr.avg_rating,
  vr.review_count
from public.venues v
cross join lateral public.venue_rating(v.id) vr
where v.is_published and not v.is_suspended;

grant select on public.venue_summaries to anon, authenticated;

-- ---------------------------------------------------------------------------
-- RLS: the public reads through the functions above; authors, venue owners
-- and admins read rows directly.
-- ---------------------------------------------------------------------------

alter table public.reviews enable row level security;

create policy "reviews: author, venue owner or admin"
  on public.reviews for select
  to authenticated
  using (author_id = (select auth.uid()) or public.owns_venue(venue_id) or (select public.is_admin()));

revoke all on public.reviews from anon, authenticated;
grant select on public.reviews to authenticated;

-- Owners already read players who booked with them; admins read everyone.

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------

revoke execute on function
  public.submit_review(uuid, integer, text),
  public.owner_reply_review(uuid, text),
  public.admin_set_review_hidden(uuid, boolean)
from public, anon;

grant execute on function
  public.submit_review(uuid, integer, text),
  public.owner_reply_review(uuid, text),
  public.admin_set_review_hidden(uuid, boolean)
to authenticated;

grant execute on function
  public.venue_rating(uuid),
  public.get_venue_reviews(uuid, integer, integer)
to anon, authenticated;
