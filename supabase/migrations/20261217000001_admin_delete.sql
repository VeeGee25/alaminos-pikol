-- Admin deletes: users, venues and reviews.
--   * admin_delete_user: anonymizes the account. Upcoming bookings are
--     cancelled (owners notified as usual), Open Play spots are given up, the
--     login and personal details are erased, and past bookings and reviews
--     stay under "Deleted user" so owners' records and stats stay correct.
--     Refused while the user still owns venues: delete those first.
--   * admin_delete_venue: a venue that was never booked is removed outright.
--     One with booking history is archived: upcoming bookings are cancelled
--     (players notified), it disappears everywhere, and past bookings keep
--     pointing at it for players' history and stats.
--   * admin_delete_review: removes a review for good.
--   * Admins may delete files in the avatars, venue-photos, payment-qr and
--     owner-documents buckets (the app clears a deleted user's or venue's
--     folders through the Storage API).

alter type public.notification_type add value if not exists 'venue_deleted';

alter table public.profiles add column deleted_at timestamptz;
alter table public.venues add column deleted_at timestamptz;

comment on column public.profiles.deleted_at is 'Set by admin_delete_user; the row stays, anonymized, for booking history.';
comment on column public.venues.deleted_at is 'Set by admin_delete_venue for venues with booking history; hidden everywhere.';

grant select (deleted_at) on public.venues to anon;

-- An archived venue can't be edited by its owner.
drop policy "venues: owners update their own" on public.venues;
create policy "venues: owners update their own"
  on public.venues for update
  to authenticated
  using (owner_id = (select auth.uid()) and deleted_at is null)
  with check (owner_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Users
-- ---------------------------------------------------------------------------

create or replace function public.admin_delete_user(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_p record;
  v_s record;
  v_name text;
begin
  if not public.is_admin() then
    raise exception 'Only admins can delete users' using errcode = '42501';
  end if;
  if p_user_id = auth.uid() then
    raise exception 'Admins cannot delete themselves' using errcode = '42501';
  end if;

  select id, full_name, deleted_at into v_p from public.profiles where id = p_user_id for update;
  if not found then
    raise exception 'User not found' using errcode = 'P0002';
  end if;
  if v_p.deleted_at is not null then
    return;
  end if;
  if exists (select 1 from public.venues where owner_id = p_user_id and deleted_at is null) then
    raise exception 'This user still owns venues. Delete their venues first.' using errcode = 'P0001';
  end if;

  -- Upcoming bookings, while the name is still there for the owner's notice.
  -- Open Play sessions they host are cancelled by bookings_cancel_open_play.
  update public.bookings
    set status = 'cancelled_by_player', cancelled_at = now()
    where booked_by = p_user_id
      and status in ('pending', 'accepted', 'auto_accepted')
      and starts_at > now();

  -- Spots in other people's upcoming Open Play.
  v_name := coalesce(public.first_name(v_p.full_name), 'A player');
  for v_s in
    select s.id, s.title, s.host_id, s.status, s.max_players, b.starts_at, b.ends_at
    from public.open_play_participants p
    join public.open_play_sessions s on s.id = p.session_id
    join public.bookings b on b.id = s.booking_id
    where p.user_id = p_user_id and p.left_at is null
      and s.status in ('open', 'full') and b.starts_at > now()
    for update of s
  loop
    update public.open_play_participants set left_at = now()
      where session_id = v_s.id and user_id = p_user_id and left_at is null;
    if v_s.status = 'full' then
      update public.open_play_sessions set status = 'open' where id = v_s.id;
    end if;
    perform public.notify(v_s.host_id, 'open_play_left', v_name || ' left your Open Play',
      v_name || ' left "' || v_s.title || '" on ' || public.booking_time_label(v_s.starts_at, v_s.ends_at) || '. '
        || (v_s.max_players - public.open_play_taken(v_s.id))::text || ' of ' || v_s.max_players::text || ' spots left.',
      '/open-play/' || v_s.id::text);
  end loop;

  -- Personal data.
  delete from public.owner_applications where user_id = p_user_id;
  delete from public.push_subscriptions where user_id = p_user_id;
  delete from public.notifications where user_id = p_user_id;
  delete from public.notification_preferences where user_id = p_user_id;
  update public.profiles
    set full_name = 'Deleted user', mobile_number = null, avatar_url = null,
        role = 'player', is_suspended = true, deleted_at = now()
    where id = p_user_id;

  -- Login: no identities, sessions or credentials left, so neither a password
  -- nor Google/Facebook signs in to this account again. Signing in with the
  -- same Google or Facebook account later creates a fresh account.
  delete from auth.identities where user_id = p_user_id;
  delete from auth.sessions where user_id = p_user_id;
  delete from auth.refresh_tokens where user_id = p_user_id::text;
  delete from auth.mfa_factors where user_id = p_user_id;
  update auth.users
    set email = null, phone = null, encrypted_password = '',
        raw_user_meta_data = '{}'::jsonb,
        raw_app_meta_data = '{"provider": "deleted", "providers": []}'::jsonb,
        banned_until = now() + interval '100 years'
    where id = p_user_id;
end;
$$;

-- Deleted accounts are left out of the user list.
create or replace function public.admin_list_users(
  p_search text default null,
  p_role public.user_role default null,
  p_suspended boolean default null,
  p_limit integer default 50,
  p_offset integer default 0
)
returns table (
  id uuid,
  full_name text,
  email text,
  mobile_number text,
  role public.user_role,
  is_suspended boolean,
  created_at timestamptz,
  last_sign_in_at timestamptz,
  booking_count bigint,
  no_show_count bigint,
  venue_count bigint,
  total_count bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_pattern text;
begin
  if not public.is_admin() then
    raise exception 'Only admins can list users' using errcode = '42501';
  end if;

  if coalesce(trim(p_search), '') <> '' then
    -- Treat % and _ in the search as plain characters.
    v_pattern := '%' || replace(replace(replace(trim(p_search), '\', '\\'), '%', '\%'), '_', '\_') || '%';
  end if;

  return query
  with matched as (
    select p.id, p.full_name, u.email::text as email, p.mobile_number, p.role, p.is_suspended, p.created_at,
           u.last_sign_in_at
    from public.profiles p
    join auth.users u on u.id = p.id
    where p.deleted_at is null
      and (p_role is null or p.role = p_role)
      and (p_suspended is null or p.is_suspended = p_suspended)
      and (
        v_pattern is null
        or p.full_name ilike v_pattern
        or u.email ilike v_pattern
        or p.mobile_number ilike v_pattern
      )
  ),
  paged as (
    select m.*, count(*) over () as total_count
    from matched m
    order by m.created_at desc, m.id
    limit greatest(least(coalesce(p_limit, 50), 200), 1)
    offset greatest(coalesce(p_offset, 0), 0)
  )
  select
    pg.id, pg.full_name, pg.email, pg.mobile_number, pg.role, pg.is_suspended, pg.created_at, pg.last_sign_in_at,
    (select count(*) from public.bookings b where b.booked_by = pg.id),
    (select count(*) from public.bookings b where b.booked_by = pg.id and b.is_no_show),
    (select count(*) from public.venues v where v.owner_id = pg.id and v.deleted_at is null),
    pg.total_count
  from paged pg
  order by pg.created_at desc, pg.id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Venues
-- ---------------------------------------------------------------------------

/**
 * Returns 'deleted' when the venue was removed outright (never booked) or
 * 'archived' when it had bookings and was hidden instead. The owner is
 * notified either way, with the admin's note when there is one.
 */
create or replace function public.admin_delete_venue(p_venue_id uuid, p_note text default null)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_venue record;
  v_note text := nullif(trim(coalesce(p_note, '')), '');
  v_cancelled integer;
begin
  if not public.is_admin() then
    raise exception 'Only admins can delete venues' using errcode = '42501';
  end if;
  if v_note is not null and char_length(v_note) > 500 then
    raise exception 'Keep the note under 500 characters.' using errcode = '22023';
  end if;

  select id, owner_id, name, slug, deleted_at into v_venue from public.venues where id = p_venue_id for update;
  if not found then
    raise exception 'Venue not found' using errcode = 'P0002';
  end if;
  if v_venue.deleted_at is not null then
    return 'archived';
  end if;

  if not exists (
    select 1 from public.bookings b join public.courts c on c.id = b.court_id where c.venue_id = p_venue_id
  ) then
    -- Courts, hours, rates, closures and photo rows go with it.
    delete from public.venues where id = p_venue_id;
    perform public.notify(v_venue.owner_id, 'venue_deleted', 'Venue deleted: ' || v_venue.name,
      v_venue.name || ' was deleted by an admin.' || coalesce(' Note from the admin: ' || v_note, ''),
      '/owner/venues');
    return 'deleted';
  end if;

  -- Players are notified by bookings_notify; hosted Open Play is cancelled too.
  update public.bookings b
    set status = 'cancelled_by_owner', cancel_reason = 'other',
        cancel_note = 'This venue was removed from Alaminos Pikol.', cancelled_at = now()
    from public.courts c
    where c.id = b.court_id and c.venue_id = p_venue_id
      and b.status in ('pending', 'accepted', 'auto_accepted')
      and b.starts_at > now();
  get diagnostics v_cancelled = row_count;

  -- Free the slug for a new venue with the same name.
  update public.venues
    set is_published = false, is_suspended = true, deleted_at = now(),
        slug = rtrim(left(slug, 60), '-') || '-removed-' || left(id::text, 8)
    where id = p_venue_id;

  perform public.notify(v_venue.owner_id, 'venue_deleted', 'Venue deleted: ' || v_venue.name,
    v_venue.name || ' was deleted by an admin. It''s hidden from players and can''t take bookings.'
      || case when v_cancelled > 0 then ' ' || v_cancelled::text || ' upcoming '
           || case when v_cancelled = 1 then 'booking was' else 'bookings were' end || ' cancelled.' else '' end
      || ' Past bookings stay in your records.'
      || coalesce(' Note from the admin: ' || v_note, ''),
    '/owner/bookings');
  return 'archived';
end;
$$;

-- An archived venue can't be suspended or restored.
create or replace function public.admin_set_venue_suspended(
  p_venue_id uuid,
  p_suspended boolean,
  p_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_venue record;
  v_note text := nullif(trim(coalesce(p_note, '')), '');
begin
  if not public.is_admin() then
    raise exception 'Only admins can suspend venues' using errcode = '42501';
  end if;
  if v_note is not null and char_length(v_note) > 500 then
    raise exception 'Keep the note under 500 characters.' using errcode = '22023';
  end if;

  select id, owner_id, name, is_suspended, deleted_at into v_venue from public.venues where id = p_venue_id for update;
  if not found or v_venue.deleted_at is not null then
    raise exception 'Venue not found' using errcode = 'P0002';
  end if;
  if v_venue.is_suspended = p_suspended then
    return;
  end if;

  update public.venues set is_suspended = p_suspended where id = p_venue_id;

  if p_suspended then
    perform public.notify(
      v_venue.owner_id,
      'venue_suspended',
      'Venue suspended: ' || v_venue.name,
      v_venue.name || ' is hidden from players and can''t take new bookings. Existing bookings stay.'
        || coalesce(' Note from the admin: ' || v_note, ''),
      '/owner/venues/' || v_venue.id
    );
  else
    perform public.notify(
      v_venue.owner_id,
      'venue_restored',
      'Venue restored: ' || v_venue.name,
      v_venue.name || ' is visible to players again'
        || case when exists (select 1 from public.venues where id = p_venue_id and is_published)
             then '.' else ' once you publish it.' end
        || coalesce(' Note from the admin: ' || v_note, ''),
      '/owner/venues/' || v_venue.id
    );
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Reviews
-- ---------------------------------------------------------------------------

create or replace function public.admin_delete_review(p_review_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Only admins can delete reviews' using errcode = '42501';
  end if;
  delete from public.reviews where id = p_review_id;
  if not found then
    raise exception 'Review not found' using errcode = 'P0002';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Storage
-- ---------------------------------------------------------------------------

create policy "admins delete user and venue files"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id in ('avatars', 'venue-photos', 'payment-qr', 'owner-documents')
    and (select public.is_admin())
  );

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------

revoke execute on function
  public.admin_delete_user(uuid),
  public.admin_delete_venue(uuid, text),
  public.admin_delete_review(uuid)
from public, anon;

grant execute on function
  public.admin_delete_user(uuid),
  public.admin_delete_venue(uuid, text),
  public.admin_delete_review(uuid)
to authenticated;
