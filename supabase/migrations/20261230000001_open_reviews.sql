-- Open reviews: any signed-in user can rate a public venue, no booking needed.
--   * one review per account per venue; posting again edits it
--   * booking_id stays on older reviews and is null on new ones
--   * suspended accounts and the venue's own owner still can't review
--   * the owner is notified of a new review, not of edits

alter table public.reviews alter column booking_id drop not null;

drop function public.submit_review(uuid, integer, text);

/** Post or edit the caller's review of a venue. Returns the review id. */
create function public.submit_venue_review(p_venue_id uuid, p_rating integer, p_comment text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_venue record;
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

  select name, owner_id into v_venue from public.venues where id = p_venue_id;
  if not found or not public.venue_is_public(p_venue_id) then
    raise exception 'Venue not found.' using errcode = 'P0002';
  end if;
  if v_venue.owner_id = v_uid then
    raise exception 'You can''t review your own venue.' using errcode = 'P0001';
  end if;
  if p_rating is null or p_rating not between 1 and 5 then
    raise exception 'Choose a rating from 1 to 5 stars.' using errcode = 'P0001';
  end if;
  if v_comment is not null and char_length(v_comment) > 1000 then
    raise exception 'Keep the comment under 1,000 characters.' using errcode = 'P0001';
  end if;

  -- One at a time per author and venue, so a double submit can't add two.
  perform pg_advisory_xact_lock(hashtextextended(p_venue_id::text || v_uid::text, 0));

  -- Accounts with several booking reviews from before edit their latest one.
  select id into v_id from public.reviews
    where venue_id = p_venue_id and author_id = v_uid
    order by created_at desc, id
    limit 1;
  if found then
    update public.reviews set rating = p_rating, comment = v_comment where id = v_id;
    return v_id;
  end if;

  insert into public.reviews (venue_id, author_id, rating, comment)
  values (p_venue_id, v_uid, p_rating, v_comment)
  returning id into v_id;

  select public.first_name(full_name) into v_author from public.profiles where id = v_uid;
  perform public.notify(v_venue.owner_id, 'review_new', 'New ' || p_rating::text || '-star review',
    v_author || ' rated ' || v_venue.name || ' ' || p_rating::text || ' out of 5'
      || case when v_comment is not null then ': "' || left(v_comment, 200) || case when char_length(v_comment) > 200 then '…' else '' end || '"' else '.' end
      || ' Reply on your reviews page.',
    '/owner/reviews');
  return v_id;
end;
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
  left join public.bookings b on b.id = r.booking_id
  left join public.courts c on c.id = b.court_id
  where r.venue_id = p_venue_id
    and not r.is_hidden
    and (public.venue_is_public(p_venue_id) or public.owns_venue(p_venue_id) or public.is_admin())
  order by r.created_at desc, r.id
  limit least(greatest(coalesce(p_limit, 20), 1), 50)
  offset greatest(coalesce(p_offset, 0), 0);
$$;

revoke execute on function public.submit_venue_review(uuid, integer, text) from public, anon;
grant execute on function public.submit_venue_review(uuid, integer, text) to authenticated;
