-- Phase 1: profiles, sign-up trigger, role helpers, RLS and admin RPCs.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text check (full_name is null or char_length(btrim(full_name)) between 2 and 100),
  -- Stored normalized as +639XXXXXXXXX (PH mobile). Not verified.
  mobile_number text check (mobile_number is null or mobile_number ~ '^\+639[0-9]{9}$'),
  avatar_url text,
  role public.user_role not null default 'player',
  is_suspended boolean not null default false,
  profile_completed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.profiles is 'One row per auth user. role/is_suspended are changed only via admin RPCs.';

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- profile_completed is derived, never set by clients.
create or replace function public.profiles_set_completed()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.profile_completed := new.full_name is not null
    and char_length(btrim(new.full_name)) >= 2
    and new.mobile_number is not null;
  return new;
end;
$$;

create trigger profiles_set_completed
  before insert or update on public.profiles
  for each row execute function public.profiles_set_completed();

-- Create a profile for every new auth user, prefilled from OAuth metadata
-- (Google: full_name/name, avatar_url/picture; Facebook: name, picture/avatar_url).
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_name text := nullif(btrim(coalesce(meta ->> 'full_name', meta ->> 'name', '')), '');
begin
  insert into public.profiles (id, full_name, avatar_url)
  values (
    new.id,
    case when char_length(v_name) between 2 and 100 then v_name end,
    nullif(coalesce(meta ->> 'avatar_url', meta ->> 'picture', ''), '')
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Role helpers (security definer so policies can call them without RLS recursion).
create or replace function public.current_user_role()
returns public.user_role
language sql
stable
security definer
set search_path = ''
as $$
  select role from public.profiles where id = auth.uid();
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.current_user_role() = 'admin', false);
$$;

create or replace function public.is_owner()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.current_user_role() in ('owner', 'admin'), false);
$$;

-- RLS
alter table public.profiles enable row level security;

create policy "profiles: read own or admin"
  on public.profiles for select
  to authenticated
  using (id = (select auth.uid()) or (select public.is_admin()));

create policy "profiles: update own"
  on public.profiles for update
  to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- Column-level privileges: clients may edit only their personal fields.
revoke all on public.profiles from anon;
revoke insert, update, delete, truncate, references, trigger on public.profiles from authenticated;
grant select on public.profiles to authenticated;
grant update (full_name, mobile_number, avatar_url) on public.profiles to authenticated;

-- Admin RPCs (UI arrives in Phase 10).
create or replace function public.admin_set_user_role(p_user_id uuid, p_role public.user_role)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Only admins can change roles' using errcode = '42501';
  end if;
  if p_user_id = auth.uid() then
    raise exception 'Admins cannot change their own role' using errcode = '42501';
  end if;
  update public.profiles set role = p_role where id = p_user_id;
  if not found then
    raise exception 'User not found' using errcode = 'P0002';
  end if;
end;
$$;

create or replace function public.admin_set_suspended(p_user_id uuid, p_suspended boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Only admins can suspend users' using errcode = '42501';
  end if;
  if p_user_id = auth.uid() then
    raise exception 'Admins cannot suspend themselves' using errcode = '42501';
  end if;
  update public.profiles set is_suspended = p_suspended where id = p_user_id;
  if not found then
    raise exception 'User not found' using errcode = 'P0002';
  end if;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.admin_set_user_role(uuid, public.user_role) from public, anon;
revoke execute on function public.admin_set_suspended(uuid, boolean) from public, anon;
grant execute on function public.admin_set_user_role(uuid, public.user_role) to authenticated;
grant execute on function public.admin_set_suspended(uuid, boolean) to authenticated;
