-- Phase 0: base extensions, shared helpers and enums.

create extension if not exists btree_gist with schema extensions;
create extension if not exists pg_cron;

-- Shared trigger function: keep updated_at current on every update.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create type public.user_role as enum ('player', 'owner', 'admin');
