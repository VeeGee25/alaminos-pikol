-- Phase 2: owner applications, venues, photos, courts, open hours, rate rules,
-- pricing-gap checks, storage buckets and the RLS that protects them.

-- ---------------------------------------------------------------------------
-- Owner applications
-- ---------------------------------------------------------------------------

create type public.application_status as enum ('pending', 'approved', 'rejected');

create table public.owner_applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  business_name text not null check (char_length(btrim(business_name)) between 2 and 120),
  contact_number text not null check (contact_number ~ '^\+639[0-9]{9}$'),
  venue_address text not null check (char_length(btrim(venue_address)) between 5 and 300),
  document_path text,
  status public.application_status not null default 'pending',
  admin_note text check (admin_note is null or char_length(admin_note) <= 1000),
  reviewed_by uuid references public.profiles (id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- At most one pending application per user.
create unique index owner_applications_one_pending
  on public.owner_applications (user_id) where status = 'pending';
create index owner_applications_status_idx on public.owner_applications (status, created_at);

create trigger owner_applications_set_updated_at
  before update on public.owner_applications
  for each row execute function public.set_updated_at();

alter table public.owner_applications enable row level security;

create policy "owner_applications: read own or admin"
  on public.owner_applications for select
  to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

-- All writes go through the RPCs below.
revoke all on public.owner_applications from anon, authenticated;
grant select on public.owner_applications to authenticated;

create or replace function public.submit_owner_application(
  p_business_name text,
  p_contact_number text,
  p_venue_address text,
  p_document_path text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles;
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'You need to be signed in' using errcode = '42501';
  end if;
  select * into v_profile from public.profiles where id = v_uid;
  if v_profile.is_suspended then
    raise exception 'Your account is suspended' using errcode = '42501';
  end if;
  if v_profile.role <> 'player' then
    raise exception 'You already have owner access' using errcode = 'P0001';
  end if;
  if p_document_path is not null and split_part(p_document_path, '/', 1) <> v_uid::text then
    raise exception 'Invalid document' using errcode = '42501';
  end if;
  if exists (select 1 from public.owner_applications where user_id = v_uid and status = 'pending') then
    raise exception 'You already have an application under review' using errcode = 'P0001';
  end if;

  insert into public.owner_applications (user_id, business_name, contact_number, venue_address, document_path)
  values (v_uid, btrim(p_business_name), p_contact_number, btrim(p_venue_address), nullif(p_document_path, ''))
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.approve_owner_application(p_id uuid, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_app public.owner_applications;
begin
  if not public.is_admin() then
    raise exception 'Only admins can review applications' using errcode = '42501';
  end if;
  select * into v_app from public.owner_applications where id = p_id for update;
  if not found then
    raise exception 'Application not found' using errcode = 'P0002';
  end if;
  if v_app.status <> 'pending' then
    raise exception 'This application was already reviewed' using errcode = 'P0001';
  end if;

  update public.owner_applications
  set status = 'approved', admin_note = nullif(btrim(p_note), ''), reviewed_by = auth.uid(), reviewed_at = now()
  where id = p_id;

  update public.profiles set role = 'owner' where id = v_app.user_id and role = 'player';
end;
$$;

create or replace function public.reject_owner_application(p_id uuid, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_app public.owner_applications;
begin
  if not public.is_admin() then
    raise exception 'Only admins can review applications' using errcode = '42501';
  end if;
  if p_note is null or char_length(btrim(p_note)) < 3 then
    raise exception 'Add a short reason for the applicant' using errcode = '22023';
  end if;
  select * into v_app from public.owner_applications where id = p_id for update;
  if not found then
    raise exception 'Application not found' using errcode = 'P0002';
  end if;
  if v_app.status <> 'pending' then
    raise exception 'This application was already reviewed' using errcode = 'P0001';
  end if;

  update public.owner_applications
  set status = 'rejected', admin_note = btrim(p_note), reviewed_by = auth.uid(), reviewed_at = now()
  where id = p_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Venues
-- ---------------------------------------------------------------------------

create table public.venues (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete restrict,
  name text not null check (char_length(btrim(name)) between 2 and 100),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 80),
  description text check (description is null or char_length(description) <= 2000),
  address text not null check (char_length(btrim(address)) between 5 and 300),
  barangay text not null check (char_length(btrim(barangay)) between 2 and 60),
  lat double precision check (lat is null or lat between -90 and 90),
  lng double precision check (lng is null or lng between -180 and 180),
  contact_number text check (contact_number is null or contact_number ~ '^\+639[0-9]{9}$'),
  amenities text[] not null default '{}',
  gcash_name text check (gcash_name is null or char_length(gcash_name) <= 100),
  gcash_number text check (gcash_number is null or gcash_number ~ '^\+639[0-9]{9}$'),
  qr_image_path text,
  cancellation_cutoff_hours integer not null default 24 check (cancellation_cutoff_hours between 0 and 168),
  cancellation_policy_note text check (cancellation_policy_note is null or char_length(cancellation_policy_note) <= 1000),
  is_published boolean not null default false,
  is_suspended boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((lat is null) = (lng is null))
);

create index venues_owner_idx on public.venues (owner_id);
create index venues_public_idx on public.venues (is_published, is_suspended);

create trigger venues_set_updated_at
  before update on public.venues
  for each row execute function public.set_updated_at();

create table public.venue_photos (
  id uuid primary key default gen_random_uuid(),
  venue_id uuid not null references public.venues (id) on delete cascade,
  path text not null check (char_length(path) between 1 and 500),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index venue_photos_venue_idx on public.venue_photos (venue_id, sort_order);

create trigger venue_photos_set_updated_at
  before update on public.venue_photos
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Courts, open hours and rate rules
-- ---------------------------------------------------------------------------

create table public.courts (
  id uuid primary key default gen_random_uuid(),
  venue_id uuid not null references public.venues (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  is_indoor boolean not null default false,
  has_lights boolean not null default false,
  surface text check (surface is null or char_length(surface) <= 60),
  bookable_until date,
  is_active boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (venue_id, name)
);

create index courts_venue_idx on public.courts (venue_id);

create trigger courts_set_updated_at
  before update on public.courts
  for each row execute function public.set_updated_at();

-- Whole hours only; end may be 24:00. A day with no rows is closed.
-- hour_range is [start_hour, end_hour) as integers, used for overlap checks.
create table public.court_open_hours (
  id uuid primary key default gen_random_uuid(),
  court_id uuid not null references public.courts (id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6),
  start_time time not null,
  end_time time not null,
  hour_range int4range generated always as (
    int4range((extract(epoch from start_time) / 3600)::int, (extract(epoch from end_time) / 3600)::int)
  ) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (start_time < end_time),
  check (extract(minute from start_time) = 0 and extract(second from start_time) = 0),
  check (extract(minute from end_time) = 0 and extract(second from end_time) = 0),
  constraint court_open_hours_no_overlap
    exclude using gist (court_id with =, weekday with =, hour_range with &&)
);

create trigger court_open_hours_set_updated_at
  before update on public.court_open_hours
  for each row execute function public.set_updated_at();

-- One row per weekday keeps the overlap constraint simple; the UI groups rows
-- with the same time range and rate into one rule.
create table public.court_rate_rules (
  id uuid primary key default gen_random_uuid(),
  court_id uuid not null references public.courts (id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6),
  start_time time not null,
  end_time time not null,
  hour_range int4range generated always as (
    int4range((extract(epoch from start_time) / 3600)::int, (extract(epoch from end_time) / 3600)::int)
  ) stored,
  hourly_rate numeric(10, 2) not null check (hourly_rate > 0 and hourly_rate < 100000),
  label text check (label is null or char_length(label) <= 40),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (start_time < end_time),
  check (extract(minute from start_time) = 0 and extract(second from start_time) = 0),
  check (extract(minute from end_time) = 0 and extract(second from end_time) = 0),
  constraint court_rate_rules_no_overlap
    exclude using gist (court_id with =, weekday with =, hour_range with &&)
);

create trigger court_rate_rules_set_updated_at
  before update on public.court_rate_rules
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Ownership / visibility helpers (security definer: callable from policies)
-- ---------------------------------------------------------------------------

create or replace function public.owns_venue(p_venue_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.venues where id = p_venue_id and owner_id = auth.uid());
$$;

create or replace function public.owns_court(p_court_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.courts c join public.venues v on v.id = c.venue_id
    where c.id = p_court_id and v.owner_id = auth.uid()
  );
$$;

create or replace function public.venue_is_public(p_venue_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.venues where id = p_venue_id and is_published and not is_suspended);
$$;

create or replace function public.court_is_public(p_court_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.courts c join public.venues v on v.id = c.venue_id
    where c.id = p_court_id and c.is_active and v.is_published and not v.is_suspended
  );
$$;

-- "<venue_id>/..." storage paths: does the caller own that venue?
create or replace function public.owns_venue_path(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.venues
    where id::text = split_part(p_name, '/', 1) and owner_id = auth.uid()
  );
$$;

-- ---------------------------------------------------------------------------
-- Pricing gaps and activation rules
-- ---------------------------------------------------------------------------

-- Open hours that have no rate rule covering them.
create or replace function public.court_pricing_gaps(p_court_id uuid)
returns table (weekday smallint, hour integer)
language sql
stable
security definer
set search_path = ''
as $$
  select h.weekday, gs.hr
  from public.court_open_hours h
  cross join lateral generate_series(lower(h.hour_range), upper(h.hour_range) - 1) as gs(hr)
  where h.court_id = p_court_id
    and not exists (
      select 1 from public.court_rate_rules r
      where r.court_id = h.court_id and r.weekday = h.weekday and r.hour_range @> gs.hr
    )
  order by 1, 2;
$$;

-- Why a court can't be active right now, or null if it can.
create or replace function public.court_activation_problem(p_court_id uuid)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_gaps integer;
begin
  if not exists (select 1 from public.court_open_hours where court_id = p_court_id) then
    return 'Set the court''s opening hours before making it active.';
  end if;
  select count(*) into v_gaps from public.court_pricing_gaps(p_court_id);
  if v_gaps > 0 then
    return format('%s open hour(s) have no rate. Add rates for every open hour before making the court active.', v_gaps);
  end if;
  return null;
end;
$$;

create or replace function public.courts_check_activation()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_problem text;
begin
  if new.is_active and (tg_op = 'INSERT' or not old.is_active) then
    v_problem := public.court_activation_problem(new.id);
    if v_problem is not null then
      raise exception '%', v_problem using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

create trigger courts_check_activation
  before insert or update of is_active on public.courts
  for each row execute function public.courts_check_activation();

-- A venue can be published only with a map location and at least one active court.
create or replace function public.venues_check_publish()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.is_published and (tg_op = 'INSERT' or not old.is_published) then
    if new.lat is null or new.lng is null then
      raise exception 'Pin the venue on the map before publishing.' using errcode = '23514';
    end if;
    if not exists (select 1 from public.courts where venue_id = new.id and is_active) then
      raise exception 'Make at least one court active before publishing.' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

create trigger venues_check_publish
  before insert or update of is_published on public.venues
  for each row execute function public.venues_check_publish();

-- ---------------------------------------------------------------------------
-- Schedule RPCs (the only way to write hours and rates)
-- ---------------------------------------------------------------------------

create or replace function public.hour_to_time(p_hour integer)
returns time
language sql
immutable
set search_path = ''
as $$
  select case when p_hour = 24 then '24:00'::time else make_time(p_hour, 0, 0) end;
$$;

/**
 * Replace a court's open hours and rate rules in one transaction.
 *   p_hours: [{"weekday":0-6,"start":0-23,"end":1-24}, ...]
 *   p_rates: [{"weekday":0-6,"start":0-23,"end":1-24,"rate":200,"label":"Night"}, ...]
 * Overnight ranges must already be split at midnight (the app does this).
 */
create or replace function public.set_court_schedule(p_court_id uuid, p_hours jsonb, p_rates jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_active boolean;
  v_problem text;
  r jsonb;
begin
  if not (public.owns_court(p_court_id) or public.is_admin()) then
    raise exception 'You can only edit your own courts' using errcode = '42501';
  end if;
  if jsonb_typeof(p_hours) <> 'array' or jsonb_typeof(p_rates) <> 'array' then
    raise exception 'Invalid schedule' using errcode = '22023';
  end if;

  select is_active into v_active from public.courts where id = p_court_id for update;

  delete from public.court_open_hours where court_id = p_court_id;
  delete from public.court_rate_rules where court_id = p_court_id;

  begin
    for r in select * from jsonb_array_elements(p_hours) loop
      if (r ->> 'start')::int not between 0 and 23 or (r ->> 'end')::int not between 1 and 24
         or (r ->> 'start')::int >= (r ->> 'end')::int then
        raise exception 'Invalid opening hours' using errcode = '22023';
      end if;
      insert into public.court_open_hours (court_id, weekday, start_time, end_time)
      values (p_court_id, (r ->> 'weekday')::smallint,
              public.hour_to_time((r ->> 'start')::int), public.hour_to_time((r ->> 'end')::int));
    end loop;

    for r in select * from jsonb_array_elements(p_rates) loop
      if (r ->> 'start')::int not between 0 and 23 or (r ->> 'end')::int not between 1 and 24
         or (r ->> 'start')::int >= (r ->> 'end')::int then
        raise exception 'Invalid rate time range' using errcode = '22023';
      end if;
      insert into public.court_rate_rules (court_id, weekday, start_time, end_time, hourly_rate, label)
      values (p_court_id, (r ->> 'weekday')::smallint,
              public.hour_to_time((r ->> 'start')::int), public.hour_to_time((r ->> 'end')::int),
              (r ->> 'rate')::numeric, nullif(btrim(r ->> 'label'), ''));
    end loop;
  exception
    when exclusion_violation then
      raise exception 'Two time ranges overlap on the same day. Adjust them so they don''t overlap.'
        using errcode = '23P01';
  end;

  if v_active then
    v_problem := public.court_activation_problem(p_court_id);
    if v_problem is not null then
      raise exception 'This court is active, so every open hour needs a rate. %', v_problem using errcode = '23514';
    end if;
  end if;
end;
$$;

/** Copy hours and rates from one of the owner's courts to another. */
create or replace function public.copy_court_schedule(p_from_court_id uuid, p_to_court_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hours jsonb;
  v_rates jsonb;
begin
  if p_from_court_id = p_to_court_id then
    raise exception 'Pick a different court to copy from' using errcode = '22023';
  end if;
  if not ((public.owns_court(p_from_court_id) and public.owns_court(p_to_court_id)) or public.is_admin()) then
    raise exception 'You can only copy between your own courts' using errcode = '42501';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
           'weekday', weekday, 'start', lower(hour_range), 'end', upper(hour_range))), '[]'::jsonb)
  into v_hours from public.court_open_hours where court_id = p_from_court_id;

  select coalesce(jsonb_agg(jsonb_build_object(
           'weekday', weekday, 'start', lower(hour_range), 'end', upper(hour_range),
           'rate', hourly_rate, 'label', label)), '[]'::jsonb)
  into v_rates from public.court_rate_rules where court_id = p_from_court_id;

  perform public.set_court_schedule(p_to_court_id, v_hours, v_rates);
end;
$$;

create or replace function public.admin_set_venue_suspended(p_venue_id uuid, p_suspended boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Only admins can suspend venues' using errcode = '42501';
  end if;
  update public.venues set is_suspended = p_suspended where id = p_venue_id;
  if not found then
    raise exception 'Venue not found' using errcode = 'P0002';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table public.venues enable row level security;
alter table public.venue_photos enable row level security;
alter table public.courts enable row level security;
alter table public.court_open_hours enable row level security;
alter table public.court_rate_rules enable row level security;

-- venues
create policy "venues: public, own or admin"
  on public.venues for select
  using ((is_published and not is_suspended) or owner_id = (select auth.uid()) or (select public.is_admin()));

create policy "venues: approved owners create their own"
  on public.venues for insert
  to authenticated
  with check (owner_id = (select auth.uid()) and (select public.is_owner()));

create policy "venues: owners update their own"
  on public.venues for update
  to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

create policy "venues: owners delete their own"
  on public.venues for delete
  to authenticated
  using (owner_id = (select auth.uid()));

-- Column privileges: payment details are for signed-in users only, and owners
-- can't change owner_id or the suspension flag.
revoke all on public.venues from anon, authenticated;
grant select (
  id, owner_id, name, slug, description, address, barangay, lat, lng, contact_number, amenities,
  cancellation_cutoff_hours, cancellation_policy_note, is_published, is_suspended, created_at, updated_at
) on public.venues to anon;
grant select on public.venues to authenticated;
grant insert (
  id, owner_id, name, slug, description, address, barangay, lat, lng, contact_number, amenities,
  gcash_name, gcash_number, qr_image_path, cancellation_cutoff_hours, cancellation_policy_note
) on public.venues to authenticated;
grant update (
  name, description, address, barangay, lat, lng, contact_number, amenities,
  gcash_name, gcash_number, qr_image_path, cancellation_cutoff_hours, cancellation_policy_note, is_published
) on public.venues to authenticated;
grant delete on public.venues to authenticated;

-- venue_photos
create policy "venue_photos: public, own or admin"
  on public.venue_photos for select
  using (public.venue_is_public(venue_id) or public.owns_venue(venue_id) or (select public.is_admin()));
create policy "venue_photos: owners insert"
  on public.venue_photos for insert to authenticated with check (public.owns_venue(venue_id));
create policy "venue_photos: owners update"
  on public.venue_photos for update to authenticated
  using (public.owns_venue(venue_id)) with check (public.owns_venue(venue_id));
create policy "venue_photos: owners delete"
  on public.venue_photos for delete to authenticated using (public.owns_venue(venue_id));

revoke all on public.venue_photos from anon, authenticated;
grant select on public.venue_photos to anon, authenticated;
grant insert (venue_id, path, sort_order), update (sort_order), delete on public.venue_photos to authenticated;

-- courts
create policy "courts: public, own or admin"
  on public.courts for select
  using ((is_active and public.venue_is_public(venue_id)) or public.owns_venue(venue_id) or (select public.is_admin()));
create policy "courts: owners insert"
  on public.courts for insert to authenticated with check (public.owns_venue(venue_id));
create policy "courts: owners update"
  on public.courts for update to authenticated
  using (public.owns_venue(venue_id)) with check (public.owns_venue(venue_id));
create policy "courts: owners delete"
  on public.courts for delete to authenticated using (public.owns_venue(venue_id) and not is_active);

revoke all on public.courts from anon, authenticated;
grant select on public.courts to anon, authenticated;
grant insert (id, venue_id, name, is_indoor, has_lights, surface, bookable_until) on public.courts to authenticated;
grant update (name, is_indoor, has_lights, surface, bookable_until, is_active) on public.courts to authenticated;
grant delete on public.courts to authenticated;

-- hours and rates: read where the court is visible; writes only via RPCs.
create policy "court_open_hours: visible courts"
  on public.court_open_hours for select
  using (public.court_is_public(court_id) or public.owns_court(court_id) or (select public.is_admin()));
create policy "court_rate_rules: visible courts"
  on public.court_rate_rules for select
  using (public.court_is_public(court_id) or public.owns_court(court_id) or (select public.is_admin()));

revoke all on public.court_open_hours, public.court_rate_rules from anon, authenticated;
grant select on public.court_open_hours, public.court_rate_rules to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Public listing view
-- ---------------------------------------------------------------------------

create view public.venue_summaries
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
  v.created_at
from public.venues v
where v.is_published and not v.is_suspended;

grant select on public.venue_summaries to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Function grants
-- ---------------------------------------------------------------------------

revoke execute on function
  public.submit_owner_application(text, text, text, text),
  public.approve_owner_application(uuid, text),
  public.reject_owner_application(uuid, text),
  public.set_court_schedule(uuid, jsonb, jsonb),
  public.copy_court_schedule(uuid, uuid),
  public.admin_set_venue_suspended(uuid, boolean),
  public.court_pricing_gaps(uuid),
  public.court_activation_problem(uuid)
from public, anon;

grant execute on function
  public.submit_owner_application(text, text, text, text),
  public.approve_owner_application(uuid, text),
  public.reject_owner_application(uuid, text),
  public.set_court_schedule(uuid, jsonb, jsonb),
  public.copy_court_schedule(uuid, uuid),
  public.admin_set_venue_suspended(uuid, boolean),
  public.court_pricing_gaps(uuid),
  public.court_activation_problem(uuid)
to authenticated;

-- ---------------------------------------------------------------------------
-- Storage buckets
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('venue-photos', 'venue-photos', true, 5242880, array['image/jpeg', 'image/png', 'image/webp']),
  ('payment-qr', 'payment-qr', false, 2097152, array['image/jpeg', 'image/png', 'image/webp']),
  ('owner-documents', 'owner-documents', false, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do nothing;

-- venue-photos: public read; owners write inside "<venue_id>/".
create policy "venue-photos: public read"
  on storage.objects for select
  using (bucket_id = 'venue-photos');
create policy "venue-photos: owner insert"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'venue-photos' and public.owns_venue_path(name));
create policy "venue-photos: owner update"
  on storage.objects for update to authenticated
  using (bucket_id = 'venue-photos' and public.owns_venue_path(name))
  with check (bucket_id = 'venue-photos' and public.owns_venue_path(name));
create policy "venue-photos: owner delete"
  on storage.objects for delete to authenticated
  using (bucket_id = 'venue-photos' and public.owns_venue_path(name));

-- payment-qr: signed-in users read; owners write inside "<venue_id>/".
create policy "payment-qr: signed-in read"
  on storage.objects for select to authenticated
  using (bucket_id = 'payment-qr');
create policy "payment-qr: owner insert"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'payment-qr' and public.owns_venue_path(name));
create policy "payment-qr: owner update"
  on storage.objects for update to authenticated
  using (bucket_id = 'payment-qr' and public.owns_venue_path(name))
  with check (bucket_id = 'payment-qr' and public.owns_venue_path(name));
create policy "payment-qr: owner delete"
  on storage.objects for delete to authenticated
  using (bucket_id = 'payment-qr' and public.owns_venue_path(name));

-- owner-documents: private; applicant writes/reads "<uid>/", admins read all.
create policy "owner-documents: applicant insert"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'owner-documents' and split_part(name, '/', 1) = (select auth.uid())::text);
create policy "owner-documents: applicant or admin read"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'owner-documents'
    and (split_part(name, '/', 1) = (select auth.uid())::text or (select public.is_admin()))
  );
